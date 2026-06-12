import type { LlmProvider } from "./provider";
import type { ParseResult } from "@/lib/types";

// Mock para desarrollar sin key de Groq.
// Devuelve siempre el ejemplo BOG→BAQ con fechas relativas a hoy.
export class MockLlmProvider implements LlmProvider {
  async parseTravelPrompt(rawPrompt: string, todayIso: string): Promise<ParseResult> {
    // Simula el caso "falta presupuesto" si el prompt no menciona cifras
    if (!/\d/.test(rawPrompt) || !/(pag|presupuesto|máximo|maximo|mil|millón|millon|\$)/i.test(rawPrompt)) {
      return {
        ok: false,
        missing: ["wtpCop"],
        clarification:
          "[MOCK] ¿Cuál es el máximo que estás dispuesto a pagar por los tiquetes (en COP)?",
      };
    }

    const base = new Date(todayIso);
    const fmt = (daysAhead: number) => {
      const d = new Date(base);
      d.setDate(d.getDate() + daysAhead);
      return d.toISOString().slice(0, 10);
    };

    return {
      ok: true,
      plan: {
        originIata: "BOG",
        destIata: "BAQ",
        originCity: "Bogotá",
        destCity: "Barranquilla",
        departDates: [fmt(30), fmt(31)],
        returnDates: [fmt(34), fmt(35)],
        wtpCop: 600_000,
        adults: 1,
        constraints: { notes: "[MOCK] plan simulado para desarrollo" },
      },
    };
  }
}
