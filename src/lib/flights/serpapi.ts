import type { FlightProvider, FlightSearchParams } from "./provider";
import type { FlightQuote } from "@/lib/types";
import { googleFlightsLink } from "./google-link";

// SerpAPI — Google Flights real vía API (serpapi.com).
// Capa gratuita: 100 búsquedas/mes. CADA combinación de fechas de CADA chequeo
// consume 1 búsqueda: con cupo gratis, mantén 1 viaje con pocas fechas y
// chequeo diario (ver MONTHLY_CALL_BUDGET en .env).
// Docs: https://serpapi.com/google-flights-api

const BASE = "https://serpapi.com/search.json";

interface SerpFlightOption {
  price?: number; // COP si currency=COP
  flights?: { airline?: string }[];
  layovers?: unknown[];
}

export class SerpApiProvider implements FlightProvider {
  async searchBest(p: FlightSearchParams): Promise<FlightQuote | null> {
    const key = process.env.SERPAPI_KEY;
    if (!key) throw new Error("SERPAPI_KEY no configurado");

    const params = new URLSearchParams({
      engine: "google_flights",
      departure_id: p.originIata,
      arrival_id: p.destIata,
      outbound_date: p.departDate,
      currency: "COP",
      hl: "es",
      adults: String(p.adults),
      type: p.returnDate ? "1" : "2", // 1 = ida y vuelta, 2 = solo ida
      api_key: key,
    });
    if (p.returnDate) params.set("return_date", p.returnDate);
    // stops en SerpAPI: 0=cualquiera, 1=solo directos, 2=máx. 1 escala
    if (p.maxStops === 0) params.set("stops", "1");
    else if (p.maxStops === 1) params.set("stops", "2");

    const res = await fetch(`${BASE}?${params}`);
    if (res.status === 429) throw new Error("SerpAPI: cupo mensual agotado (429)");
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`SerpAPI ${res.status}: ${body.slice(0, 300)}`);
    }

    const data = await res.json();
    if (data.error) throw new Error(`SerpAPI: ${String(data.error).slice(0, 200)}`);

    const options: SerpFlightOption[] = [
      ...(data.best_flights ?? []),
      ...(data.other_flights ?? []),
    ].filter((o: SerpFlightOption) => typeof o.price === "number");

    if (options.length === 0) return null;

    const best = options.reduce((a, b) => (a.price! <= b.price! ? a : b));

    return {
      departDate: p.departDate,
      returnDate: p.returnDate,
      // Google Flights con `adults=N` ya devuelve el precio del grupo
      priceCop: Math.round(best.price!),
      airline: best.flights?.[0]?.airline ?? "N/A",
      stops: best.layovers?.length ?? 0,
      deepLink: googleFlightsLink(p.originIata, p.destIata, p.departDate, p.returnDate),
    };
  }
}
