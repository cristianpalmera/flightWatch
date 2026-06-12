import { describe, it, expect } from "vitest";
import { decide, shouldNotify, percentile, type EngineInput } from "./engine";
import type { FlightQuote } from "@/lib/types";

const quote = (priceCop: number): FlightQuote => ({
  departDate: "2026-07-10",
  returnDate: "2026-07-13",
  priceCop,
  airline: "AV",
  stops: 0,
  deepLink: "https://example.com",
});

const base: Omit<EngineInput, "bestQuote"> = {
  wtpCop: 600_000,
  historicalPrices: [700_000, 680_000, 650_000, 640_000, 630_000, 620_000],
  pricesLast48h: [650_000],
  daysToDeparture: 40,
};

describe("decide", () => {
  it("COMPRA_YA: bajo WTP y bajo percentil 25", () => {
    const d = decide({ ...base, bestQuote: quote(590_000) });
    expect(d.level).toBe("COMPRA_YA");
  });

  it("COMPRA_YA forzado: ≤21 días y bajo WTP, aunque no sea mínimo histórico", () => {
    const d = decide({
      ...base,
      bestQuote: quote(599_000),
      daysToDeparture: 15,
      historicalPrices: [500_000, 510_000, 520_000, 530_000, 540_000, 550_000], // p25 < precio
    });
    expect(d.level).toBe("COMPRA_YA");
    expect(d.reason).toContain("15 días");
  });

  it("NO compra con histórico insuficiente aunque esté bajo WTP (espera datos)", () => {
    const d = decide({
      ...base,
      bestQuote: quote(590_000),
      historicalPrices: [600_000, 610_000], // < 6 snapshots
    });
    expect(d.level).toBe("ATENTO"); // cae a regla 3a (≤ WTP×1.10)
  });

  it("ATENTO: precio cerca del presupuesto (≤ WTP×1.10)", () => {
    const d = decide({ ...base, bestQuote: quote(655_000) });
    expect(d.level).toBe("ATENTO");
  });

  it("ATENTO: caída ≥8% en 48h aunque esté caro", () => {
    const d = decide({
      ...base,
      bestQuote: quote(800_000),
      pricesLast48h: [900_000, 870_000],
    });
    expect(d.level).toBe("ATENTO");
    expect(d.reason).toContain("%");
  });

  it("ESPERA: caro y sin señales", () => {
    const d = decide({ ...base, bestQuote: quote(900_000), pricesLast48h: [910_000] });
    expect(d.level).toBe("ESPERA");
  });

  it("NO fuerza compra cerca de la fecha si excede WTP", () => {
    const d = decide({ ...base, bestQuote: quote(700_000), daysToDeparture: 10 });
    expect(d.level).not.toBe("COMPRA_YA");
  });
});

describe("shouldNotify", () => {
  it("notifica transición a COMPRA_YA", () => {
    expect(shouldNotify("ESPERA", "COMPRA_YA")).toBe(true);
    expect(shouldNotify("ATENTO", "COMPRA_YA")).toBe(true);
  });
  it("notifica ESPERA → ATENTO", () => {
    expect(shouldNotify("ESPERA", "ATENTO")).toBe(true);
  });
  it("NO notifica degradaciones ni repeticiones", () => {
    expect(shouldNotify("COMPRA_YA", "COMPRA_YA")).toBe(false);
    expect(shouldNotify("COMPRA_YA", "ESPERA")).toBe(false);
    expect(shouldNotify("ATENTO", "ESPERA")).toBe(false);
    expect(shouldNotify("ESPERA", "ESPERA")).toBe(false);
  });
});

describe("percentile", () => {
  it("p25 de lista ordenada", () => {
    expect(percentile([100, 200, 300, 400, 500], 0.25)).toBe(200);
  });
  it("interpola valores intermedios", () => {
    expect(percentile([100, 200], 0.25)).toBe(125);
  });
});
