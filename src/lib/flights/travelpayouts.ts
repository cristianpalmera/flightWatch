import type { FlightProvider, FlightSearchParams } from "./provider";
import type { FlightQuote } from "@/lib/types";
import { googleFlightsLink } from "./google-link";

// Travelpayouts / Aviasales Data API (gratis, sin límite duro).
// ADVERTENCIA CONSCIENTE: son precios CACHEADOS de búsquedas de otros usuarios
// (2-7 días de antigüedad). Pueden faltar combinaciones de fechas (devuelve
// "sin ofertas") y el precio puede diferir del actual. Por eso el link de
// verificación sigue apuntando a Google Flights antes de comprar.
// Docs: https://support.travelpayouts.com/hc/en-us/articles/203956163

const BASE = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates";

interface TpItem {
  origin: string;
  destination: string;
  departure_at: string; // ISO datetime
  return_at?: string;
  price: number;
  airline: string;
  transfers: number;
  return_transfers?: number;
  link?: string; // ruta relativa en aviasales con marker de afiliado
}

export class TravelpayoutsProvider implements FlightProvider {
  async searchBest(p: FlightSearchParams): Promise<FlightQuote | null> {
    const token = process.env.TRAVELPAYOUTS_TOKEN;
    if (!token) throw new Error("TRAVELPAYOUTS_TOKEN no configurado");

    const params = new URLSearchParams({
      origin: p.originIata,
      destination: p.destIata,
      departure_at: p.departDate,
      currency: "cop",
      sorting: "price",
      limit: "10",
      one_way: p.returnDate ? "false" : "true",
    });
    if (p.returnDate) params.set("return_at", p.returnDate);
    if (p.maxStops === 0) params.set("direct", "true");

    const res = await fetch(`${BASE}?${params}`, {
      headers: { "X-Access-Token": token },
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Travelpayouts ${res.status}: ${body.slice(0, 300)}`);
    }

    const data = await res.json();
    if (data.success === false)
      throw new Error(`Travelpayouts: ${JSON.stringify(data.error ?? data).slice(0, 200)}`);

    const items: TpItem[] = data.data ?? [];
    if (items.length === 0) return null; // sin datos en caché para esta combinación

    // Filtrar por escalas si aplica (transfers de ida y de regreso)
    const eligible = items.filter((it) => {
      if (p.maxStops == null) return true;
      const outOk = it.transfers <= p.maxStops;
      const retOk = it.return_transfers == null || it.return_transfers <= p.maxStops;
      return outOk && retOk;
    });
    if (eligible.length === 0) return null;

    const best = eligible.reduce((a, b) => (a.price <= b.price ? a : b));

    return {
      departDate: p.departDate,
      returnDate: p.returnDate,
      // El precio de Aviasales es por 1 pasajero; lo escalamos al grupo.
      priceCop: Math.round(best.price) * p.adults,
      airline: best.airline ?? "N/A",
      stops: best.transfers ?? 0,
      // Link de verificación: Google Flights (precio cacheado puede estar viejo)
      deepLink: googleFlightsLink(p.originIata, p.destIata, p.departDate, p.returnDate),
    };
  }
}
