import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";

const Body = z.object({ email: z.string().email(), password: z.string() });

// Rate limit simple en memoria: 5 intentos por email cada 15 min.
// Suficiente para una instancia; si se escala a varias, mover a Redis.
const attempts = new Map<string, { count: number; resetAt: number }>();

function tooManyAttempts(email: string): boolean {
  const now = Date.now();
  const a = attempts.get(email);
  if (!a || now > a.resetAt) {
    attempts.set(email, { count: 1, resetAt: now + 15 * 60_000 });
    return false;
  }
  a.count++;
  return a.count > 5;
}

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  if (tooManyAttempts(email))
    return NextResponse.json(
      { error: "Demasiados intentos. Espera 15 minutos." },
      { status: 429 }
    );

  const user = await db.user.findUnique({ where: { email } });
  // Mismo mensaje exista o no el usuario: no revelar qué correos están registrados
  const invalid = NextResponse.json(
    { error: "Correo o contraseña incorrectos" },
    { status: 401 }
  );
  if (!user) return invalid;
  if (!(await verifyPassword(parsed.data.password, user.passwordHash))) return invalid;

  attempts.delete(email);
  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
