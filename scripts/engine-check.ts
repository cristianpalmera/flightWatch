// Verificación del motor de decisión sin framework (node:assert).
// Espejo de engine.test.ts para entornos donde vitest no corre.
// Uso: npx tsx scripts/engine-check.ts
import assert from "node:assert";
import { decide, shouldNotify, percentile } from "../src/lib/decision/engine";
import type { EngineInput } from "../src/lib/decision/engine";
import type { FlightQuote } from "../src/lib/types";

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

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}:`, (e as Error).message);
    process.exitCode = 1;
  }
}

console.log("decide():");
check("COMPRA_YA bajo WTP y bajo p25", () =>
  assert.equal(decide({ ...base, bestQuote: quote(590_000) }).level, "COMPRA_YA"));

check("COMPRA_YA forzado a ≤21 días bajo WTP", () => {
  const d = decide({
    ...base,
    bestQuote: quote(599_000),
    daysToDeparture: 15,
    historicalPrices: [500_000, 510_000, 520_000, 530_000, 540_000, 550_000],
  });
  assert.equal(d.level, "COMPRA_YA");
  assert.ok(d.reason.includes("15 días"));
});

check("histórico insuficiente no dispara compra (cae a ATENTO)", () =>
  assert.equal(
    decide({ ...base, bestQuote: quote(590_000), historicalPrices: [600_000, 610_000] }).level,
    "ATENTO"
  ));

check("ATENTO cerca del presupuesto", () =>
  assert.equal(decide({ ...base, bestQuote: quote(655_000) }).level, "ATENTO"));

check("ATENTO por caída ≥8% en 48h", () => {
  const d = decide({ ...base, bestQuote: quote(800_000), pricesLast48h: [900_000, 870_000] });
  assert.equal(d.level, "ATENTO");
});

check("ESPERA caro sin señales", () =>
  assert.equal(
    decide({ ...base, bestQuote: quote(900_000), pricesLast48h: [910_000] }).level,
    "ESPERA"
  ));

check("no fuerza compra cerca de fecha si excede WTP", () =>
  assert.notEqual(
    decide({ ...base, bestQuote: quote(700_000), daysToDeparture: 10 }).level,
    "COMPRA_YA"
  ));

console.log("shouldNotify():");
check("notifica transiciones a COMPRA_YA", () => {
  assert.equal(shouldNotify("ESPERA", "COMPRA_YA"), true);
  assert.equal(shouldNotify("ATENTO", "COMPRA_YA"), true);
});
check("notifica ESPERA→ATENTO", () => assert.equal(shouldNotify("ESPERA", "ATENTO"), true));
check("no notifica degradaciones ni repeticiones", () => {
  assert.equal(shouldNotify("COMPRA_YA", "COMPRA_YA"), false);
  assert.equal(shouldNotify("COMPRA_YA", "ESPERA"), false);
  assert.equal(shouldNotify("ATENTO", "ESPERA"), false);
  assert.equal(shouldNotify("ESPERA", "ESPERA"), false);
});

console.log("percentile():");
check("p25 exacto", () => assert.equal(percentile([100, 200, 300, 400, 500], 0.25), 200));
check("interpolación", () => assert.equal(percentile([100, 200], 0.25), 125));

console.log(`\n${passed} pruebas pasaron${process.exitCode ? " (CON FALLOS)" : ", 0 fallos"}`);
