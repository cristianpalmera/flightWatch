import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth/session";

// Helper para API routes protegidas:
//   const user = await requireUser();
//   if (user instanceof NextResponse) return user; // 401
export async function requireUser() {
  const userId = await getSessionUserId();
  if (!userId)
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user)
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  return user;
}
