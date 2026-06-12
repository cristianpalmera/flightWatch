import type { FlightProvider, FlightSearchParams } from "./provider";
import type { FlightQuote } from "@/lib/types";
import { googleFlightsLink } from "./google-link";

// Amadeus Self-Service API.
// PROD vs TEST: el sandbox (test.api) es gratis pero sus precios pueden diferir
// de los reales. Se controla con AMADEUS_ENV=test|production.
const BASE =
  process.env.AMADEUS_ENV === "production"
    ? "https://api.amadeus.com"
    : "https://test.api.amadeus.com";

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000)
    return cachedToken.token;

  const id = process.env.AMADEUS_CLIENT_ID;
  const secret = process.env.AMADEUS_CLIENT_SECRET;
  if (!id || !secret) throw new Error("Credenciales de Amadeus no configuradas");

  const res = await fetch(`${BASE}/v1/security/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: id,
      client_secret: secret,
    }),
  });
  if (!res.ok) throw new Error(`Amadeus auth falló: ${res.status}`);

  const data = await res.json();
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cachedToken.token;
}

export class AmadeusProvider implements FlightProvider {
  async searchBest(p: FlightSearchParams): Promise<FlightQuote | null> {
    const token = await getToken();

    const params = new URLSearchParams({
      originLocationCode: p.originIata,
      destinationLocationCode: p.destIata,
      departureDate: p.departDate,
      adults: String(p.adults),
      currencyCode: "COP",
      max: "10",
    });
    if (p.returnDate) params.set("returnDate", p.returnDate);
    if (p.maxStops === 0) params.set("nonStop", "true");

    const res = await fetch(`${BASE}/v2/shopping/flight-offers?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 429) throw new RateLimitError();
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Amadeus search ${res.status}: ${body.slice(0, 300)}`);
    }

    const data = await res.json();
    const offers: AmadeusOffer[] = data.data ?? [];
    if (offers.length === 0) return null;

    // Filtrar por escalas si aplica (nonStop ya filtra el caso 0; esto cubre maxStops=1)
    const eligible = offers.filter((o) => {
      if (p.maxStops == null) return true;
      return o.itineraries.every((it) => it.segments.length - 1 <= p.maxStops!);
    });
    if (eligible.length === 0) return null;

    const best = eligible.reduce((a, b) =>
      parseFloat(a.price.grandTotal) <= parseFloat(b.price.grandTotal) ? a : b
    );

    return {
      departDate: p.departDate,
      returnDate: p.returnDate,
      priceCop: Math.round(parseFloat(best.price.grandTotal)),
      airline: best.validatingAirlineCodes?.[0] ?? "N/A",
      stops: Math.max(...best.itineraries.map((it) => it.segments.length - 1)),
      deepLink: googleFlightsLink(p.originIata, p.destIata, p.departDate, p.returnDate),
    };
  }
}

export class RateLimitError extends Error {
  constructor() {
    super("Amadeus rate limit (429)");
  }
}

interface AmadeusOffer {
  price: { grandTotal: string };
  validatingAirlineCodes?: string[];
  itineraries: { segments: unknown[] }[];
}
