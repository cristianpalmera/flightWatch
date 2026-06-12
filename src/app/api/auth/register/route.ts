import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, validatePasswordPolicy } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";

const Body = z.object({
  email: z.string().email("Email inválido"),
  password: z.string(),
});

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  const { email, password } = parsed.data;

  const policyError = validatePasswordPolicy(password);
  if (policyError) return NextResponse.json({ error: policyError }, { status: 400 });

  const existing = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (existing)
    return NextResponse.json({ error: "Ese correo ya está registrado" }, { status: 409 });

  const user = await db.user.create({
    data: { email: email.toLowerCase(), passwordHash: await hashPassword(password) },
  });

  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
