# FlightWatch — Arquitectura

Monitoreo inteligente de precios de vuelos a partir de un prompt en lenguaje natural.

## Flujo principal

```
Usuario escribe prompt
   → LLM (Groq, gratis) lo convierte a plan estructurado (JSON)
   → Usuario CONFIRMA el plan interpretado (evita errores de parseo)
   → Se crea un "trip" monitoreado
   → Worker (cron cada 12h) consulta precios en Amadeus por cada combinación de fechas
   → Guarda snapshot en Postgres (histórico propio)
   → Motor de decisión evalúa reglas
   → Si cambia el nivel de alerta → email vía Resend con link de compra
```

## Componentes

| Componente | Tecnología | Por qué |
|---|---|---|
| Web (frontend + API) | Next.js 14 (App Router) | Un solo deploy, SSR, API routes |
| ORM / BD | Prisma + PostgreSQL | Migraciones versionadas, tipado |
| Auth | Email + contraseña (bcrypt + sesión JWT en cookie httpOnly) | Decisión del usuario |
| Parser de prompts | Groq API (Llama 3.3 70B, capa gratuita) detrás de interfaz `LlmProvider` | Costo cero; intercambiable por Anthropic/OpenAI/self-hosted |
| Precios de vuelos | Amadeus Self-Service API (sandbox gratis) detrás de interfaz `FlightProvider` | Legal y estable; intercambiable por SerpAPI si se paga después |
| Worker | Proceso Node con cron (Railway cron service) | Corre 24/7 independiente del web |
| Email | Resend (gratis 100/día) | Simple, buena entregabilidad |
| Hosting | Railway (web + worker + Postgres) | Todo en un sitio, ~USD $5/mes |

## Motor de decisión (reglas acordadas: WTP + histórico)

Niveles, evaluados en orden:

1. **COMPRA_YA**: precio ≤ WTP **y** precio ≤ percentil 25 del histórico del trip (mín. 6 snapshots).
2. **COMPRA_YA (forzado)**: faltan ≤ 21 días para la ida y precio ≤ WTP → recomendar comprar
   aunque no esté en mínimo histórico (los precios suben fuerte a ~21 y ~14 días).
3. **ATENTO**: precio ≤ WTP × 1.10 **o** caída ≥ 8% en las últimas 48h.
4. **ESPERA**: todo lo demás.

Anti-spam: máximo 1 email/día por trip, excepto transición a COMPRA_YA (inmediato).
Si a 14 días del vuelo nunca se cumplió WTP → email final honesto: "tu presupuesto no se va a
cumplir; el mejor precio observado fue X" con link.

## Límites del MVP (capa gratuita Amadeus ≈ 2.000 llamadas/mes)

- Máx. **2 trips activos por usuario**.
- Máx. **6 combinaciones de fechas por trip** (p. ej. 2 fechas ida × 2 regreso = 4 búsquedas).
- Frecuencia: cada **12h**.
- Presupuesto de llamadas: 2 chequeos/día × 6 búsquedas × N trips → con 5 usuarios llenos
  (10 trips) ≈ 3.600/mes → **excede el cupo**. Mitigación: el worker reparte el cupo y degrada
  a 24h automáticamente si la proyección mensual supera 1.800 llamadas.

## Modelo de datos (resumen)

- `User`: email, passwordHash.
- `Trip`: dueño, prompt original, plan parseado (origen/destino IATA, listas de fechas de ida y
  regreso, WTP en COP, restricciones), estado, nivel de alerta actual.
- `PriceSnapshot`: trip, fecha ida/regreso concreta, precio total, aerolínea, link, timestamp.
- `Alert`: trip, nivel, precio que la disparó, email enviado, timestamp.

## Estructura de carpetas

```
flightwatch/
├── prisma/schema.prisma
├── src/
│   ├── app/              # páginas y API routes (Next.js)
│   ├── lib/
│   │   ├── llm/          # interfaz LlmProvider + groq.ts + mock.ts
│   │   ├── flights/      # interfaz FlightProvider + amadeus.ts + mock.ts
│   │   ├── decision/     # motor de reglas (puro, testeable)
│   │   ├── email/        # plantillas + resend.ts
│   │   └── auth/         # sesiones, hash
│   └── worker/           # cron de monitoreo
├── .env.example
└── package.json
```

## Riesgos aceptados (registrados para ser honestos)

- Amadeus sandbox a veces difiere de precios reales de venta → el link de compra apunta a
  Google Flights para que el usuario verifique el precio final.
- Groq capa gratuita tiene rate limits → suficiente para parseo de prompts (volumen bajo).
- Multi-usuario desde el día 1 + API gratis = cupos estrictos; escalar requiere pagar.
