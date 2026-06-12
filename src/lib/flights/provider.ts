// Interfaz intercambiable de proveedor de precios.
// Hoy: Travelpayouts/Aviasales (gratis, cacheado). Amadeus quedó obsoleto
// (portal Self-Service cerrado el 17-jul-2026). Futuro: SerpAPI si se paga.
import type { FlightQuote } from "@/lib/types";
import { AmadeusProvider } from "./amadeus";
import { TravelpayoutsProvider } from "./travelpayouts";
import { SerpApiProvider } from "./serpapi";
import { MockFlightProvider } from "./mock";

export interface FlightSearchParams {
  originIata: string;
  destIata: string;
  departDate: string; // yyyy-mm-dd
  returnDate: string | null;
  adults: number;
  maxStops?: number;
}

export interface FlightProvider {
  // Devuelve la MEJOR oferta (más barata que cumpla restricciones) o null si no hay vuelos.
  searchBest(params: FlightSearchParams): Promise<FlightQuote | null>;
}

export function getFlightProvider(): FlightProvider {
  switch (process.env.FLIGHT_PROVIDER) {
    case "serpapi":
      return new SerpApiProvider();
    case "travelpayouts":
      return new TravelpayoutsProvider();
    case "amadeus":
      return new AmadeusProvider();
    default:
      return new MockFlightProvider();
  }
}
