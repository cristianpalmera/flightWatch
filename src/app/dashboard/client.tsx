"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer,
} from "recharts";
import type { TravelPlan } from "@/lib/types";

const cop = (n: number) => `$${n.toLocaleString("es-CO")}`;

const LEVEL_LABEL: Record<string, string> = {
  COMPRA_YA: "🟢 Compra ya",
  ATENTO: "🟡 Atento",
  ESPERA: "🔴 Espera",
};

interface Snapshot { priceCop: number; takenAt: string; departDate: string }
interface Alert { level: string; reason: string; createdAt: string }
interface Trip {
  id: string; originIata: string; destIata: string; status: string;
  departDates: string[]; returnDates: string[]; wtpCop: number;
  currentLevel: string; rawPrompt: string;
  snapshots: Snapshot[]; alerts: Alert[];
}

export default function DashboardClient() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/trips");
    if (res.status === 401) return router.push("/login");
    setTrips((await res.json()).trips ?? []);
    setLoaded(true);
  }, [router]);

  useEffect(() => { refresh(); }, [refresh]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <div className="container">
      <div className="row spread" style={{ marginBottom: 24 }}>
        <h1>✈️ FlightWatch</h1>
        <button className="secondary" onClick={logout}>Salir</button>
      </div>

      <PromptFlow onCreated={refresh} activeCount={trips.filter((t) => t.status === "ACTIVE").length} />

      {loaded && trips.length === 0 && (
        <p className="muted">Aún no monitoreas ningún viaje. Describe el primero arriba. ⬆️</p>
      )}
      {trips.map((t) => <TripCard key={t.id} trip={t} onChanged={refresh} />)}
    </div>
  );
}

function PromptFlow({ onCreated, activeCount }: { onCreated: () => void; activeCount: number }) {
  const [prompt, setPrompt] = useState("");
  const [plan, setPlan] = useState<TravelPlan | null>(null);
  const [clarification, setClarification] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const atLimit = activeCount >= 2;

  async function parse() {
    setLoading(true); setError(""); setClarification(""); setPlan(null);
    const res = await fetch("/api/trips/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawPrompt: prompt }),
    });
    setLoading(false);
    const data = await res.json();
    if (!res.ok) return setError(data.error);
    if (data.ok) setPlan(data.plan);
    else setClarification(data.clarification);
  }

  async function confirm() {
    if (!plan) return;
    setLoading(true); setError("");
    const res = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawPrompt: prompt, plan }),
    });
    setLoading(false);
    if (!res.ok) return setError((await res.json()).error);
    setPrompt(""); setPlan(null);
    onCreated();
  }

  return (
    <div className="card">
      <h2>Describe tu viaje</h2>
      <p className="muted" style={{ marginBottom: 12 }}>
        Incluye origen, destino, fechas posibles de ida y regreso, y tu presupuesto máximo.
        Ej.: &quot;Quiero ir de Bogotá a Barranquilla saliendo jueves o viernes 10 u 11 de julio,
        regreso lunes o martes, máximo 600 mil pesos&quot;.
      </p>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Escribe tu plan de viaje..."
        disabled={atLimit}
      />
      <div className="row" style={{ marginTop: 12 }}>
        <button onClick={parse} disabled={loading || prompt.length < 10 || atLimit}>
          {loading ? "Interpretando..." : "Interpretar plan"}
        </button>
        {atLimit && <span className="muted">Límite de 2 monitoreos activos alcanzado.</span>}
      </div>
      {error && <p className="error">{error}</p>}
      {clarification && <p className="error" style={{ color: "var(--yellow)" }}>🤔 {clarification}</p>}

      {plan && (
        <div style={{ marginTop: 16, background: "var(--bg)", borderRadius: 8, padding: 16 }}>
          <h2>Confirma tu plan</h2>
          <p><strong>{plan.originCity} ({plan.originIata}) → {plan.destCity} ({plan.destIata})</strong></p>
          <p>Ida: {plan.departDates.join(" o ")}</p>
          <p>Regreso: {plan.returnDates.length ? plan.returnDates.join(" o ") : "solo ida"}</p>
          <p>Presupuesto máx.: <strong>{cop(plan.wtpCop)} COP</strong> · {plan.adults} pasajero(s)</p>
          {plan.constraints?.notes && <p className="muted">Nota: {plan.constraints.notes}</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <button onClick={confirm} disabled={loading}>✓ Así es, monitorear</button>
            <button className="secondary" onClick={() => setPlan(null)}>Corregir prompt</button>
          </div>
        </div>
      )}
    </div>
  );
}

function TripCard({ trip, onChanged }: { trip: Trip; onChanged: () => void }) {
  const data = [...trip.snapshots]
    .reverse()
    .map((s) => ({ fecha: s.takenAt.slice(5, 10), precio: s.priceCop }));
  const lastAlert = trip.alerts[0];

  async function cancel() {
    if (!confirm("¿Cancelar este monitoreo?")) return;
    await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
    onChanged();
  }

  return (
    <div className="card">
      <div className="row spread">
        <h2>{trip.originIata} → {trip.destIata}</h2>
        <span className={`badge ${trip.currentLevel}`}>{LEVEL_LABEL[trip.currentLevel]}</span>
      </div>
      <p className="muted">
        Ida: {trip.departDates.join(" / ")}
        {trip.returnDates.length > 0 && <> · Regreso: {trip.returnDates.join(" / ")}</>}
        {" "}· Presupuesto: {cop(trip.wtpCop)} COP
        {trip.status !== "ACTIVE" && <> · <strong>{trip.status}</strong></>}
      </p>

      {lastAlert && <p style={{ margin: "8px 0", fontSize: "0.92rem" }}>{lastAlert.reason}</p>}

      {data.length >= 2 ? (
        <div style={{ height: 180, marginTop: 8 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <XAxis dataKey="fecha" fontSize={11} />
              <YAxis fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={40} />
              <Tooltip formatter={(v) => [`${cop(Number(v))} COP`, "Precio"]} />
              <ReferenceLine y={trip.wtpCop} stroke="var(--green)" strokeDasharray="4 4"
                label={{ value: "Tu presupuesto", fontSize: 11, fill: "var(--green)" }} />
              <Line type="monotone" dataKey="precio" stroke="var(--primary)" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="muted" style={{ marginTop: 8 }}>
          📊 El historial de precios aparecerá tras los primeros chequeos (cada 12h).
        </p>
      )}

      {trip.status === "ACTIVE" && (
        <button className="secondary" style={{ marginTop: 12 }} onClick={cancel}>
          Cancelar monitoreo
        </button>
      )}
    </div>
  );
}
