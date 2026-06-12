import type { FlightProvider, FlightSearchParams } from "./provider";
import type { FlightQuote } from "@/lib/types";
import { googleFlightsLink } from "./google-link";

// Mock determinista-con-ruido para desarrollo y pruebas end-to-end.
// Simula un precio base por ruta que decae y luego sube al acercarse la fecha,
// con ruido diario — suficiente para ejercitar el motor de decisión.
export class MockFlightProvider implements FlightProvider {
  async searchBest(p: FlightSearchParams): Promise<FlightQuote | null> {
    const route = `${p.originIata}-${p.destIata}`;
    const basePrice = 200_000 + (hash(route) % 400_000); // 200k–600k según ruta

    const daysToFlight = Math.max(
      1,
      Math.round((Date.parse(p.departDate) - Date.now()) / 86_400_000)
    );

    // Curva en U: caro lejos, mínimo ~30-45 días antes, caro cerca
    const curve =
      daysToFlight > 45 ? 1.15 : daysToFlight > 21 ? 0.85 : daysToFlight > 14 ? 1.1 : 1.4;

    // Ruido diario reproducible (mismo precio dentro del mismo día)
    const today = new Date().toISOString().slice(0, 10);
    const noise = 0.9 + ((hash(route + p.departDate + today) % 21) / 100); // 0.90–1.10

    const oneWay = Math.round(basePrice * curve * noise);
    const priceCop = p.returnDate ? Math.round(oneWay * 1.9) : oneWay;

    return {
      departDate: p.departDate,
      returnDate: p.returnDate,
      priceCop: priceCop * p.adults,
      airline: ["AV", "LA", "VE"][hash(route) % 3], // Avianca, LATAM, Wingo (simulado)
      stops: 0,
      deepLink: googleFlightsLink(p.originIata, p.destIata, p.departDate, p.returnDate),
    };
  }
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
