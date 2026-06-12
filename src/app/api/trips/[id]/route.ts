import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { db } from "@/lib/db";

// Cancelar un monitoreo (solo el dueño puede)
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = await requireUser();
  if (user instanceof NextResponse) return user;

  const trip = await db.trip.findUnique({ where: { id: params.id } });
  if (!trip || trip.userId !== user.id)
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  await db.trip.update({ where: { id: trip.id }, data: { status: "CANCELLED" } });
  return NextResponse.json({ ok: true });
}
