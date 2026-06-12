# FlightWatch — Guía de puesta en marcha

Sigue estos pasos en orden. Tiempo estimado: 45-60 minutos.

## 1. Cuentas que debes crear (todas gratis)

| Servicio | Para qué | Dónde | Qué copiar |
|---|---|---|---|
| **Groq** | Parser de prompts (LLM gratis) | console.groq.com → API Keys | `GROQ_API_KEY` |
| **Amadeus** | Precios de vuelos | developers.amadeus.com → My Apps → Create App | `AMADEUS_CLIENT_ID` y `AMADEUS_CLIENT_SECRET` |
| **Resend** | Envío de emails | resend.com → API Keys | `RESEND_API_KEY` |
| **Railway** | Hosting (web + worker + BD) | railway.app (login con GitHub) | — |
| **GitHub** | Repositorio del código | github.com | — |

Notas críticas:
- **Amadeus**: empieza en entorno *Test* (gratis, ~2.000 llamadas/mes). Los precios del
  sandbox pueden diferir de los reales — por eso los emails enlazan a Google Flights
  para verificar. Cuando valides el producto, pasa a *Production* (sigue teniendo capa gratis).
- **Resend**: sin dominio propio solo puedes enviarte emails a TI mismo desde
  `onboarding@resend.dev`. Para enviar a otros usuarios necesitas verificar un dominio
  (~USD $10/año el dominio). Para el MVP con pocos usuarios de prueba, suficiente empezar así.

## 2. Probar en tu PC (opcional pero recomendado)

Requisitos: Node 20+ y una BD Postgres (puedes crear una gratis en Railway y usarla remota).

```bash
cd flightwatch
npm install
cp .env.example .env        # llena las variables; deja providers en "mock" si aún no tienes keys
npx prisma migrate dev      # crea las tablas
npm run dev                 # web en http://localhost:3000
npm run worker              # en otra terminal: ejecuta un chequeo de precios
```

Con `LLM_PROVIDER=mock`, `FLIGHT_PROVIDER=mock` y `EMAIL_PROVIDER=mock` todo el flujo
funciona sin ninguna key (los emails se imprimen en la consola del worker).

## 3. Subir a GitHub

```bash
cd flightwatch
git init && git add . && git commit -m "FlightWatch MVP"
# crea un repo vacío en GitHub y:
git remote add origin https://github.com/TU_USUARIO/flightwatch.git
git push -u origin main
```

## 4. Desplegar en Railway

1. railway.app → **New Project** → **Deploy from GitHub repo** → elige `flightwatch`.
2. En el proyecto: **+ New** → **Database** → **PostgreSQL**. Railway crea `DATABASE_URL`.
3. En el servicio web → **Variables** → agrega (referencia `DATABASE_URL` desde la BD):
   ```
   DATABASE_URL   = ${{Postgres.DATABASE_URL}}
   AUTH_SECRET    = (genera: openssl rand -base64 32)
   LLM_PROVIDER   = groq
   GROQ_API_KEY   = ...
   FLIGHT_PROVIDER = amadeus
   AMADEUS_CLIENT_ID = ...
   AMADEUS_CLIENT_SECRET = ...
   AMADEUS_ENV    = test
   EMAIL_PROVIDER = resend
   RESEND_API_KEY = ...
   EMAIL_FROM     = onboarding@resend.dev   (o alertas@tudominio.com si verificaste dominio)
   APP_URL        = (la URL pública que te da Railway)
   ```
4. **Worker (cron):** **+ New** → **Empty Service** → conéctalo al mismo repo.
   - Variables: las mismas del web (puedes usar *Shared Variables*).
   - Settings → **Cron Schedule**: `0 5,17 * * *` (5:00 y 17:00 UTC = 0:00 y 12:00 Colombia).
   - Settings → **Custom Start Command**: `npm run worker`
   - Build command: `npm ci && npx prisma generate`
5. En el servicio web → Settings → **Generate Domain** para tener URL pública.

## 5. Verificación post-deploy

1. Abre la URL → regístrate con tu correo real.
2. Escribe un prompt de viaje completo (con presupuesto) → confirma el plan.
3. En Railway, entra al servicio worker → **Deployments** → corre manualmente una vez
   (botón ⋮ → Redeploy) y revisa los logs: debe registrar snapshot y nivel de alerta.
4. Si el nivel cambió a ATENTO/COMPRA_YA, revisa tu bandeja de entrada.

## Costos reales (sé consciente)

- Railway: ~USD $5/mes (plan Hobby) una vez agotado el crédito inicial.
- Todo lo demás: $0 mientras estés en capas gratuitas.
- Cuello de botella para crecer: cupo de Amadeus (2 monitoreos/usuario) y
  dominio verificado en Resend para enviar emails a terceros.
