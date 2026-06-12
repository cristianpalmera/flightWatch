// Worker de monitoreo — se ejecuta como cron en Railway (cada 12h).
// Flujo por trip activo:
//   1. Expirar trips cuya fecha de ida ya pasó
//   2. Presupuesto de API: degradar frecuencia si se proyecta exceder cupo Amadeus
//   3. Buscar la mejor oferta entre todas las combinaciones de fechas
//   4. Guardar snapshot, decidir nivel, registrar alerta y notificar si aplica
//   5. Recomendación final forzada a 14 días si nunca se cumplió el WTP
import { PrismaClient, type Trip } from "@prisma/client";
import { getFlightProvider } from "@/lib/flights/provider";
import { RateLimitError } from "@/lib/flights/amadeus";
import { decide, shouldNotify } from "@/lib/decision/engine";
import { sendAlertEmail, sendFinalEmail } from "@/lib/email/send";
import type { FlightQuote } from "@/lib/types";

const db = new PrismaClient();
// Cupo mensual de llamadas a la API de vuelos (configurable por proveedor):
// SerpAPI gratis = 100/mes → usa 90. Amadeus era 1.800. Por defecto, conservador.
const MONTHLY_CALL_BUDGET = Number(process.env.MONTHLY_CALL_BUDGET ?? 90);

async function main() {
  console.log(`[worker] inicio ${new Date().toISOString()}`);
  const today = new Date().toISOString().slice(0, 10);

  const trips = await db.trip.findMany({ where: { status: "ACTIVE" } });
  const provider = getFlightProvider();

  // 2. Presupuesto de llamadas: si la proyección mensual excede el cupo, solo
  // procesamos cada trip una vez al día (el cron corre 2 veces/día).
  const totalCombos = trips.reduce(
    (sum: number, t: Trip) =>
      sum + t.departDates.length * Math.max(t.returnDates.length, 1),
    0
  );
  const projectedMonthly = totalCombos * 2 * 30;
  const degraded = projectedMonthly > MONTHLY_CALL_BUDGET;
  const hour = new Date().getUTCHours();
  if (degraded && hour >= 12) {
    console.log(
      `[worker] proyección ${projectedMonthly} llamadas/mes > ${MONTHLY_CALL_BUDGET}: corrida vespertina omitida (modo degradado 24h)`
    );
    return;
  }

  for (const trip of trips) {
    try {
      const futureDeparts = trip.departDates.filter((d: string) => d > today);
      if (futureDeparts.length === 0) {
        await db.trip.update({ where: { id: trip.id }, data: { status: "EXPIRED" } });
        console.log(`[worker] ${trip.originIata}→${trip.destIata} expirado`);
        continue;
      }

      // 3. Mejor oferta entre combinaciones
      const constraints = (trip.constraints ?? {}) as { maxStops?: number };
      let best: FlightQuote | null = null;
      const returns = trip.returnDates.length > 0 ? trip.returnDates : [null];
      for (const dep of futureDeparts) {
        for (const ret of returns) {
          const quote = await provider.searchBest({
            originIata: trip.originIata,
            destIata: trip.destIata,
            departDate: dep,
            returnDate: ret,
            adults: trip.adults,
            maxStops: constraints.maxStops,
          });
          if (quote && (!best || quote.priceCop < best.priceCop)) best = quote;
          await sleep(350); // respetar rate limit por segundo de Amadeus
        }
      }

      if (!best) {
        console.log(
          `[worker] ${trip.originIata}→${trip.destIata}: sin ofertas (ruta/fechas sin vuelos)`
        );
        continue;
      }

      // 4. Snapshot + decisión
      await db.priceSnapshot.create({
        data: {
          tripId: trip.id,
          departDate: best.departDate,
          returnDate: best.returnDate,
          priceCop: best.priceCop,
          airline: best.airline,
          stops: best.stops,
          deepLink: best.deepLink,
        },
      });

      const history: { priceCop: number; takenAt: Date }[] =
        await db.priceSnapshot.findMany({
          where: { tripId: trip.id },
          orderBy: { takenAt: "asc" },
          select: { priceCop: true, takenAt: true },
        });
      const cutoff48h = Date.now() - 48 * 3_600_000;
      const daysToDeparture = Math.round(
        (Date.parse(futureDeparts[0]) - Date.now()) / 86_400_000
      );

      const decision = decide({
        bestQuote: best,
        wtpCop: trip.wtpCop,
        historicalPrices: history.map((h) => h.priceCop),
        pricesLast48h: history
          .filter((h) => h.takenAt.getTime() >= cutoff48h)
          .map((h) => h.priceCop),
        daysToDeparture,
      });

      const prevLevel = trip.currentLevel;
      const notify = shouldNotify(prevLevel, decision.level);

      // Anti-spam adicional: máx. 1 email no urgente por día por trip
      let emailSent = false;
      if (notify) {
        const urgent = decision.level === "COMPRA_YA";
        const lastEmail = await db.alert.findFirst({
          where: { tripId: trip.id, emailSent: true },
          orderBy: { createdAt: "desc" },
        });
        const sentToday =
          lastEmail && lastEmail.createdAt.toISOString().slice(0, 10) === today;
        if (urgent || !sentToday) {
          const user = await db.user.findUnique({ where: { id: trip.userId } });
          if (user) {
            await sendAlertEmail(user.email, trip, decision);
            emailSent = true;
          }
        }
      }

      await db.alert.create({
        data: {
          tripId: trip.id,
          level: decision.level,
          priceCop: best.priceCop,
          reason: decision.reason,
          emailSent,
        },
      });
      await db.trip.update({
        where: { id: trip.id },
        data: { currentLevel: decision.level },
      });

      // 5. Cierre honesto: a 14 días, si nunca se cumplió el WTP, email final
      if (daysToDeparture <= 14 && trip.status === "ACTIVE") {
        const everUnderWtp = history.some((h) => h.priceCop <= trip.wtpCop);
        if (!everUnderWtp) {
          const user = await db.user.findUnique({ where: { id: trip.userId } });
          const minPrice = Math.min(...history.map((h) => h.priceCop));
          if (user) await sendFinalEmail(user.email, trip, minPrice, best);
          await db.trip.update({ where: { id: trip.id }, data: { status: "DECIDED" } });
        }
      }

      console.log(
        `[worker] ${trip.originIata}→${trip.destIata} (${best.departDate}${best.returnDate ? `/${best.returnDate}` : ""}): ${prevLevel} → ${decision.level} @ ${best.priceCop.toLocaleString("es-CO")} COP (email: ${emailSent})`
      );
    } catch (e) {
      if (e instanceof RateLimitError) {
        console.error(`[worker] rate limit de Amadeus; abortando corrida`);
        break; // no insistir: mejor esperar a la siguiente corrida
      }
      console.error(`[worker] error en trip ${trip.id}:`, e);
      // seguir con los demás trips: un fallo no debe tumbar el monitoreo de todos
    }
  }

  console.log(`[worker] fin ${new Date().toISOString()}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

main()
  .catch((e) => {
    console.error("[worker] error fatal:", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
