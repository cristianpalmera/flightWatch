# Guía de ejecución en tu PC (Windows) — paso a paso

Esta guía te lleva de cero a la app corriendo en tu computador, **sin necesidad de
ninguna cuenta ni API key** (modo mock). Las cuentas solo se necesitan para el
despliegue real (eso está en `SETUP.md`).

---

## Paso 0 — Instalar requisitos (una sola vez)

1. **Node.js 20 o superior**
   - Descarga el instalador LTS de https://nodejs.org → ejecuta → siguiente, siguiente.
   - Verifica: abre **PowerShell** y escribe:
     ```powershell
     node --version    # debe mostrar v20.x o v22.x
     npm --version
     ```

2. **PostgreSQL** (la base de datos). Dos opciones — elige UNA:

   **Opción A (recomendada, sin instalar nada): Postgres gratis en la nube**
   - Entra a https://railway.app o https://neon.tech (Neon es 100% gratis).
   - Crea un proyecto → PostgreSQL → copia la cadena de conexión
     (empieza con `postgresql://...`). La usarás en el Paso 2.

   **Opción B: Postgres local**
   - Descarga de https://www.postgresql.org/download/windows/ → instala
     (recuerda la contraseña que pongas al usuario `postgres`).
   - Tu cadena será: `postgresql://postgres:TU_CONTRASEÑA@localhost:5432/flightwatch`

---

## Paso 1 — Instalar dependencias del proyecto

En PowerShell:

```powershell
cd "C:\Users\crisa\OneDrive\Documentos\Claude\Projects\seguimiento vuelos\flightwatch"
npm install
```

Tarda 1-3 minutos. Si OneDrive da problemas con `node_modules` (lentitud o errores
de sincronización), mueve la carpeta del proyecto fuera de OneDrive
(p. ej. `C:\dev\flightwatch`) — recomendado para desarrollo.

---

## Paso 2 — Configurar variables de entorno

```powershell
copy .env.example .env
notepad .env
```

Edita estas líneas y guarda:

```
DATABASE_URL="postgresql://...tu cadena del Paso 0..."
AUTH_SECRET="cualquier-texto-largo-y-aleatorio-de-mas-de-32-caracteres"
LLM_PROVIDER="mock"
FLIGHT_PROVIDER="mock"
EMAIL_PROVIDER="mock"
```

Los tres providers en `mock` = todo funciona sin keys: el parser simula la
interpretación, los precios son simulados (con curva realista) y los "emails"
se imprimen en la consola.

---

## Paso 3 — Crear las tablas de la base de datos

```powershell
npx prisma migrate dev --name init
```

Debe terminar con "Your database is now in sync with your schema".

---

## Paso 4 — Arrancar la aplicación web

```powershell
npm run dev
```

Abre http://localhost:3000 en tu navegador. Deberías ver la pantalla de login.

**Prueba el flujo completo:**
1. Regístrate (correo cualquiera + contraseña con letras y números, mín. 8).
2. En el dashboard, escribe un prompt **que incluya cifra de presupuesto**, p. ej.:
   > Quiero ir de Bogotá a Barranquilla saliendo jueves o viernes 10 u 11 de julio,
   > regreso lunes o martes, máximo 600 mil pesos
3. Clic en **Interpretar plan** → revisa el plan → **✓ Así es, monitorear**.
4. Prueba también un prompt SIN presupuesto: verás la pregunta de aclaración
   (el sistema no inventa datos).

---

## Paso 5 — Ejecutar el monitoreo (worker)

Deja `npm run dev` corriendo y abre una **segunda** ventana de PowerShell:

```powershell
cd "C:\Users\crisa\OneDrive\Documentos\Claude\Projects\seguimiento vuelos\flightwatch"
npm run worker
```

Verás en consola algo como:

```
[worker] inicio 2026-06-11T...
[email MOCK] para: tu@correo.com
  asunto: 🟡 BOG→BAQ: $XXX.XXX COP — ...
[worker] trip xxx: ESPERA → ATENTO @ XXX COP (email: true)
[worker] fin
```

Corre `npm run worker` varias veces: cada corrida agrega un punto al histórico.
Refresca el dashboard y verás la **gráfica de precios** con la línea de tu presupuesto.
(En producción esto corre solo, 2 veces al día.)

---

## Paso 6 — Verificar el motor de decisión (opcional)

```powershell
npm run check:engine    # 12 pruebas de las reglas de compra
```

---

## Activar datos REALES (cuando quieras)

Cambia en `.env` y reinicia:

| Variable | Valor | Necesitas |
|---|---|---|
| `LLM_PROVIDER` | `groq` | Key gratis de console.groq.com |
| `FLIGHT_PROVIDER` | `amadeus` | App gratis en developers.amadeus.com |
| `EMAIL_PROVIDER` | `resend` | Key de resend.com (solo te envía a TI sin dominio propio) |

Puedes activarlos de a uno (p. ej. solo Groq primero). Para el despliegue 24/7
en la nube, sigue `SETUP.md` (secciones 3 a 5).

---

## Problemas comunes

- **`npm install` falla en OneDrive** → mueve el proyecto a `C:\dev\flightwatch`.
- **`prisma migrate` no conecta** → revisa que la `DATABASE_URL` no tenga comillas
  extra y que la BD esté activa (Neon/Railway las pausan tras inactividad; ábrelas).
- **Puerto 3000 ocupado** → `npm run dev -- -p 3001`.
- **El worker no encuentra trips** → primero crea un monitoreo en el dashboard.
- **PowerShell bloquea scripts** → ejecuta una vez:
  `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`
