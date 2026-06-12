// Tipos compartidos del dominio

import { z } from "zod";

// Lo que el LLM debe extraer del prompt del usuario.
// Si un campo obligatorio no se puede inferir, el parser devuelve `missing`
// y la UI le pregunta al usuario en vez de inventar datos.
export const TravelPlanSchema = z.object({
  originIata: z.string().length(3),
  destIata: z.string().length(3),
  originCity: z.string(),
  destCity: z.string(),
  departDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(3),
  returnDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(3),
  wtpCop: z.number().int().positive(),
  adults: z.number().int().min(1).max(9).default(1),
  constraints: z
    .object({
      maxStops: z.number().int().min(0).max(2).optional(),
      airlinePrefs: z.array(z.string()).optional(),
      notes: z.string().optional(),
    })
    .optional(),
});

export type TravelPlan = z.infer<typeof TravelPlanSchema>;

export type ParseResult =
  | { ok: true; plan: TravelPlan }
  | { ok: false; missing: string[]; clarification: string };

export interface FlightQuote {
  departDate: string;
  returnDate: string | null;
  priceCop: number;
  airline: string;
  stops: number;
  deepLink: string;
}

export type AlertLevel = "ESPERA" | "ATENTO" | "COMPRA_YA";

export interface Decision {
  level: AlertLevel;
  reason: string;
  bestQuote: FlightQuote;
}
