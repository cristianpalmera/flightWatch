import type { Decision, FlightQuote } from "@/lib/types";
import type { Trip } from "@prisma/client";

const cop = (n: number) => `$${n.toLocaleString("es-CO")} COP`;

const LEVEL_META = {
  COMPRA_YA: { emoji: "🟢", title: "¡Buen momento para comprar!", color: "#16a34a" },
  ATENTO: { emoji: "🟡", title: "El precio se está moviendo a tu favor", color: "#ca8a04" },
  ESPERA: { emoji: "🔴", title: "Aún no es momento de comprar", color: "#dc2626" },
} as const;

function shell(inner: string): string {
  return `<!DOCTYPE html><html><body style="font-family:system-ui,Arial,sans-serif;background:#f5f5f5;padding:24px;margin:0">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
    <p style="font-size:13px;color:#888;margin:0 0 16px">✈️ FlightWatch</p>
    ${inner}
    <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
    <p style="font-size:12px;color:#999">Los precios provienen de datos de aerolíneas y pueden variar al momento de la compra. Verifica siempre el precio final en el enlace antes de pagar.</p>
  </div></body></html>`;
}

export function alertEmailHtml(trip: Trip, d: Decision): { subject: string; html: string } {
  const m = LEVEL_META[d.level];
  const q = d.bestQuote;
  const subject = `${m.emoji} ${trip.originIata}→${trip.destIata}: ${cop(q.priceCop)} — ${m.title}`;

  const html = shell(`
    <h2 style="color:${m.color};margin:0 0 8px">${m.emoji} ${m.title}</h2>
    <p style="font-size:15px;color:#333">${d.reason}</p>
    <div style="background:#f8fafc;border-radius:8px;padding:16px;margin:16px 0">
      <p style="margin:4px 0"><strong>Ruta:</strong> ${trip.originIata} → ${trip.destIata}</p>
      <p style="margin:4px 0"><strong>Ida:</strong> ${q.departDate}${q.returnDate ? ` &nbsp;·&nbsp; <strong>Regreso:</strong> ${q.returnDate}` : " (solo ida)"}</p>
      <p style="margin:4px 0"><strong>Precio:</strong> <span style="font-size:20px;color:${m.color}">${cop(q.priceCop)}</span> &nbsp;·&nbsp; Tu presupuesto: ${cop(trip.wtpCop)}</p>
      <p style="margin:4px 0"><strong>Aerolínea:</strong> ${q.airline} · ${q.stops === 0 ? "directo" : `${q.stops} escala(s)`}</p>
    </div>
    ${
      d.level === "COMPRA_YA"
        ? `<a href="${q.deepLink}" style="display:inline-block;background:${m.color};color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Verificar y comprar →</a>`
        : `<a href="${q.deepLink}" style="color:#2563eb">Ver vuelos en Google Flights →</a>`
    }`);

  return { subject, html };
}

export function finalEmailHtml(
  trip: Trip,
  minPriceObserved: number,
  current: FlightQuote
): { subject: string; html: string } {
  const subject = `⏳ ${trip.originIata}→${trip.destIata}: decisión final — tu presupuesto no se alcanzó`;
  const html = shell(`
    <h2 style="color:#475569;margin:0 0 8px">⏳ Es hora de decidir</h2>
    <p style="font-size:15px;color:#333">Faltan ~14 días para tu viaje y el precio nunca bajó a tu presupuesto de <strong>${cop(trip.wtpCop)}</strong>. Te lo decimos con honestidad: es muy poco probable que baje desde aquí; históricamente los precios <em>suben</em> en las últimas dos semanas.</p>
    <div style="background:#f8fafc;border-radius:8px;padding:16px;margin:16px 0">
      <p style="margin:4px 0"><strong>Mejor precio que observamos:</strong> ${cop(minPriceObserved)}</p>
      <p style="margin:4px 0"><strong>Precio actual:</strong> ${cop(current.priceCop)}</p>
    </div>
    <p style="font-size:15px;color:#333">Opciones: comprar ahora al precio actual, ajustar fechas/presupuesto y crear un nuevo monitoreo, o dejar pasar este viaje.</p>
    <a href="${current.deepLink}" style="display:inline-block;background:#475569;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Ver precio actual →</a>
    <p style="font-size:13px;color:#888;margin-top:16px">Este monitoreo se cierra con este correo.</p>`);
  return { subject, html };
}
