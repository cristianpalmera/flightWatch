// Motor de decisión — función PURA (sin BD, sin red) para poder testearla a fondo.
// Reglas acordadas (ver ARCHITECTURE.md):
//   1. COMPRA_YA: precio ≤ WTP y precio ≤ p25 del histórico (mín. 6 snapshots)
//   2. COMPRA_YA forzado: ≤ 21 días para la ida y precio ≤ WTP
//   3. ATENTO: precio ≤ WTP×1.10 o caída ≥ 8% en 48h
//   4. ESPERA: el resto
import type { AlertLevel, Decision, FlightQuote } from "@/lib/types";

export interface EngineInput {
  bestQuote: FlightQuote; // la mejor oferta del chequeo actual
  wtpCop: number;
  historicalPrices: number[]; // precios de snapshots anteriores (mejor por chequeo)
  pricesLast48h: number[]; // precios de las últimas 48h (incluye anteriores al actual)
  daysToDeparture: number; // días hasta la fecha de ida más próxima
}

const MIN_HISTORY = 6;
const PERCENTILE = 0.25;
const ATENTO_MARGIN = 1.1;
const DROP_THRESHOLD = 0.08;
const FORCE_DAYS = 21;

export function decide(input: EngineInput): Decision {
  const { bestQuote, wtpCop, historicalPrices, pricesLast48h, daysToDeparture } = input;
  const price = bestQuote.priceCop;
  const fmt = (n: number) => `$${n.toLocaleString("es-CO")} COP`;

  // Regla 2 primero: cerca de la fecha no esperamos mínimos históricos
  if (daysToDeparture <= FORCE_DAYS && price <= wtpCop) {
    return {
      level: "COMPRA_YA",
      reason: `Faltan ${daysToDeparture} días para tu viaje y el precio (${fmt(price)}) está dentro de tu presupuesto (${fmt(wtpCop)}). Los precios tienden a subir desde este punto: recomendamos comprar ya.`,
      bestQuote,
    };
  }

  // Regla 1: WTP + percentil 25 del histórico
  if (price <= wtpCop && historicalPrices.length >= MIN_HISTORY) {
    const p25 = percentile(historicalPrices, PERCENTILE);
    if (price <= p25) {
      return {
        level: "COMPRA_YA",
        reason: `El precio (${fmt(price)}) está dentro de tu presupuesto (${fmt(wtpCop)}) y entre los más bajos que hemos observado para esta ruta (percentil 25: ${fmt(Math.round(p25))}). Buen momento para comprar.`,
        bestQuote,
      };
    }
  }

  // Regla 3a: cerca del presupuesto
  if (price <= wtpCop * ATENTO_MARGIN) {
    return {
      level: "ATENTO",
      reason: `El precio (${fmt(price)}) está cerca de tu presupuesto (${fmt(wtpCop)}). Te avisaremos si entra en zona de compra.`,
      bestQuote,
    };
  }

  // Regla 3b: caída fuerte reciente
  if (pricesLast48h.length >= 2) {
    const max48h = Math.max(...pricesLast48h);
    if (max48h > 0 && (max48h - price) / max48h >= DROP_THRESHOLD) {
      const dropPct = Math.round(((max48h - price) / max48h) * 100);
      return {
        level: "ATENTO",
        reason: `El precio cayó ${dropPct}% en las últimas 48h (de ${fmt(max48h)} a ${fmt(price)}). Aún está sobre tu presupuesto, pero la tendencia es favorable.`,
        bestQuote,
      };
    }
  }

  return {
    level: "ESPERA",
    reason: `El precio actual (${fmt(price)}) está por encima de tu presupuesto (${fmt(wtpCop)}) y no muestra señales de compra. Seguimos monitoreando.`,
    bestQuote,
  };
}

// ¿Debe enviarse email? Solo en transiciones que aportan información:
// - cualquier transición a COMPRA_YA (urgente, siempre)
// - ESPERA → ATENTO (el precio se está moviendo a tu favor)
// - degradaciones (ATENTO/COMPRA_YA → ESPERA) NO se notifican por email para no
//   generar ansiedad; quedan visibles en el dashboard.
export function shouldNotify(prev: AlertLevel, next: AlertLevel): boolean {
  if (next === "COMPRA_YA" && prev !== "COMPRA_YA") return true;
  if (prev === "ESPERA" && next === "ATENTO") return true;
  return false;
}

export function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}
