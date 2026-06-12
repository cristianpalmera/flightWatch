import type { LlmProvider } from "./provider";
import type { ParseResult } from "@/lib/types";
import { TravelPlanSchema } from "@/lib/types";
import { buildSystemPrompt } from "./prompt-template";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

export class GroqProvider implements LlmProvider {
  async parseTravelPrompt(rawPrompt: string, todayIso: string): Promise<ParseResult> {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new Error("GROQ_API_KEY no configurado");

    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0, // extracción determinista, no creatividad
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: buildSystemPrompt(todayIso) },
          { role: "user", content: rawPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Groq error ${res.status}: ${body.slice(0, 300)}`);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("Groq devolvió respuesta vacía");

    let json: unknown;
    try {
      json = JSON.parse(content);
    } catch {
      throw new Error("El LLM no devolvió JSON válido");
    }

    return validateParseResult(json, todayIso);
  }
}

// Validación defensiva: NUNCA confiar ciegamente en la salida del LLM.
export function validateParseResult(json: unknown, todayIso: string): ParseResult {
  const obj = json as Record<string, unknown>;

  if (obj?.ok === false) {
    return {
      ok: false,
      missing: Array.isArray(obj.missing) ? (obj.missing as string[]) : ["desconocido"],
      clarification:
        typeof obj.clarification === "string"
          ? obj.clarification
          : "Necesito más información sobre tu viaje.",
    };
  }

  const parsed = TravelPlanSchema.safeParse(obj?.plan);
  if (!parsed.success) {
    return {
      ok: false,
      missing: parsed.error.issues.map((i) => i.path.join(".")),
      clarification:
        "No pude interpretar bien tu plan. ¿Puedes repetirlo indicando ciudad de origen, destino, fechas posibles y tu presupuesto máximo?",
    };
  }

  // Las fechas deben ser futuras y el regreso posterior a la ida
  const plan = parsed.data;
  const allDates = [...plan.departDates, ...plan.returnDates];
  if (allDates.some((d) => d <= todayIso)) {
    return {
      ok: false,
      missing: ["departDates"],
      clarification: "Las fechas interpretadas quedaron en el pasado. ¿Puedes confirmar las fechas exactas de tu viaje?",
    };
  }
  if (
    plan.returnDates.length > 0 &&
    Math.min(...plan.returnDates.map(Date.parse)) <=
      Math.max(...plan.departDates.map(Date.parse))
  ) {
    return {
      ok: false,
      missing: ["returnDates"],
      clarification: "Las fechas de regreso quedaron antes que las de ida. ¿Puedes confirmarlas?",
    };
  }

  return { ok: true, plan };
}
