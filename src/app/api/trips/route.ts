import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { db } from "@/lib/db";
import { TravelPlanSchema } from "@/lib/types";

const MAX_ACTIVE_TRIPS = 2; // cupo por capa gratuita de Amadeus (ver ARCHITECTURE.md)
const MAX_DATE_COMBOS = 6;

const Body = z.object({
  rawPrompt: z.string().min(10).max(2000),
  plan: TravelPlanSchema, // el plan YA confirmado por el usuario en la UI
});

// Paso 2 del flujo: el usuario confirmó el plan interpretado → crear monitoreo.
export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (user instanceof NextResponse) return user;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Plan inválido" }, { status: 400 });

  const { rawPrompt, plan } = parsed.data;

  const combos = plan.departDates.length * Math.max(plan.returnDates.length, 1);
  if (combos > MAX_DATE_COMBOS)
    return NextResponse.json(
      { error: `Máximo ${MAX_DATE_COMBOS} combinaciones de fechas por monitoreo (tienes ${combos}). Reduce las fechas alternativas.` },
      { status: 400 }
    );

  const activeCount = await db.trip.count({
    where: { userId: user.id, status: "ACTIVE" },
  });
  if (activeCount >= MAX_ACTIVE_TRIPS)
    return NextResponse.json(
      { error: `Tienes ${activeCount} monitoreos activos (máximo ${MAX_ACTIVE_TRIPS}). Cancela uno para crear otro.` },
      { status: 409 }
    );

  const trip = await db.trip.create({
    data: {
      userId: user.id,
      rawPrompt,
      originIata: plan.originIata,
      destIata: plan.destIata,
      departDates: plan.departDates,
      returnDates: plan.returnDates,
      wtpCop: plan.wtpCop,
      adults: plan.adults,
      constraints: plan.constraints ?? undefined,
    },
  });

  return NextResponse.json({ ok: true, tripId: trip.id });
}

export async function GET() {
  const user = await requireUser();
  if (user instanceof NextResponse) return user;

  const trips = await db.trip.findMany({
    where: { userId: user.id, status: { not: "CANCELLED" } },
    orderBy: { createdAt: "desc" },
    include: {
      snapshots: { orderBy: { takenAt: "desc" }, take: 60 },
      alerts: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });

  return NextResponse.json({ trips });
}
