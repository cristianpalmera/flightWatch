import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { getLlmProvider } from "@/lib/llm/provider";

const Body = z.object({ rawPrompt: z.string().min(10).max(2000) });

// Paso 1 del flujo: prompt → plan interpretado.
// NO crea el trip todavía: el usuario debe confirmar primero.
export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (user instanceof NextResponse) return user;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "El prompt debe tener entre 10 y 2000 caracteres" },
      { status: 400 }
    );

  const todayIso = new Date().toISOString().slice(0, 10);
  try {
    const result = await getLlmProvider().parseTravelPrompt(parsed.data.rawPrompt, todayIso);
    return NextResponse.json(result);
  } catch (e) {
    console.error("parse error:", e);
    return NextResponse.json(
      { error: "No pude interpretar tu plan en este momento. Intenta de nuevo." },
      { status: 502 }
    );
  }
}
