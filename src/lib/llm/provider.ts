// Interfaz intercambiable de LLM: hoy Groq (gratis), mañana lo que sea.
import type { ParseResult } from "@/lib/types";
import { GroqProvider } from "./groq";
import { MockLlmProvider } from "./mock";

export interface LlmProvider {
  parseTravelPrompt(rawPrompt: string, todayIso: string): Promise<ParseResult>;
}

export function getLlmProvider(): LlmProvider {
  switch (process.env.LLM_PROVIDER) {
    case "groq":
      return new GroqProvider();
    default:
      return new MockLlmProvider();
  }
}
