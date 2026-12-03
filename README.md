# ShiftFlow

ShiftFlow is a browser-based scheduling demo for cleaning supervisors. The Finnish dashboard shows shifts, staffing counts, absences, and employee availability. Supervisors can record a full-day absence, see why each employee is eligible or ineligible for a released shift, and assign a replacement.

**Public demo:** [shiftflow-demo.onrender.com](https://shiftflow-demo.onrender.com/)

After inactivity, the first visit may take about a minute while the free Render service wakes up. Wait for the dashboard to load. If it shows an error, select **Yritä uudelleen**.

## Stack and prerequisites

The frontend uses Vue 3, Vite, TypeScript and Tailwind CSS. The backend uses standalone Fastify, TypeScript, Zod for request validation, and Kysely and better-sqlite3 for SQLite. ESLint, vue-tsc and Vitest provide local checks.

Use Node.js 24.16.0 or later within the 24.x line and npm. The npm scripts work on Windows and Linux. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` for the commands below.

## Install and develop

Run these commands from the repository root.

```text
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies relative `/api` requests to Fastify on port 3000. You can also query http://127.0.0.1:3000/api/health directly. To try the workflow on Render, open the public demo above.

1. Select **Aino Usvalehto** under **Kirjaa poissaolo**, submit, and confirm the absence. This releases her 08.00 and 13.00 shifts.
2. Under **Vuorot ilman tekijää**, open the 08.00 shift and assign **Oskari Pilvipuro**.
3. Open the 13.00 shift to see why no employee is eligible.
4. Select **Nollaa demo** and confirm to restore the starting schedule.

Each demo session starts with fictional data for 1.12.2026 in Helsinki, including eight shifts, two open shifts, and one recorded absence. The API gives each session its own in-memory SQLite database. The dashboard stores the session ID in `sessionStorage` so reloading the same tab keeps its schedule.

Replacement eligibility requires an active employee who is available for the entire shift and has no overlapping absence or assigned shift. Adjacent shifts are allowed. The demo omits travel time between sites.

## Demo API

Create a session with `POST /api/demo/sessions` and send its returned `sessionId` in the `X-Demo-Session` header for schedule requests. The health endpoint is available without a session.

| Method and path | Request or result |
| --- | --- |
| `GET /api/health` | Returns `{"status":"ok"}` |
| `POST /api/demo/sessions` | Returns `{ "sessionId": "…" }` and HTTP 201 |
| `GET /api/demo` | Returns the demo date, Helsinki time zone, staffing and absence counts, employee availability and absence status, and shifts with customer details |
| `POST /api/absences` | Takes `{ "employeeId": 1 }` and returns the full-day absence and released shift IDs. A repeated request returns the existing absence and an empty list of released shifts |
| `GET /api/shifts/:shiftId/replacements` | Lists all employees with eligibility and reasons for an open shift |
| `PUT /api/shifts/:shiftId/assignment` | Takes `{ "employeeId": 2 }` and assigns an eligible employee to the open shift |
| `POST /api/demo/reset` | Restores the original fixture for the current session and returns the updated dashboard data |

Use `Content-Type: application/json` when sending a body. Shift boundaries are UTC Unix milliseconds. Format them for display in `Europe/Helsinki`. API errors contain an `error.code` and a Finnish `error.message`. Ineligible assignments return HTTP 409 with `error.reasons`.

The server holds up to 100 sessions per process. A session expires after 30 minutes of inactivity. The server reclaims expired sessions on access or when creating a session. Restarting the process discards all sessions.

## Build and start

```text
npm run build
npm run start
```

Open http://127.0.0.1:3000. Fastify serves both the built frontend and the API. Set the `HOST` and `PORT` environment variables before startup to override the defaults of `127.0.0.1` and `3000`. Keep the `dist/frontend` and `dist/backend` directories together when running the build.

## Render deployment

The demo is deployed on Render. To reproduce the deployment, create a **Blueprint** in the Render Dashboard from the repository using [render.yaml](render.yaml). The Blueprint configures one Free Node.js web service in Frankfurt. It pins Node.js to 24.16.0, runs `npm ci --include=dev && npm run build`, and starts the server with `npm start`. Fastify binds to `0.0.0.0` on Render's assigned port and serves the dashboard and API on the same origin.

Render checks `/api/health`. After deploying, open the assigned service URL and run the absence, replacement, and reset workflow above.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start Vite and Fastify together |
| `npm run dev:frontend` | Start Vite |
| `npm run dev:backend` | Start Fastify with TypeScript watch mode |
| `npm run build` | Build both applications |
| `npm run build:frontend` | Build static frontend files |
| `npm run build:backend` | Compile the backend to JavaScript |
| `npm run start` | Run the compiled server with Node.js |
| `npm run test` | Run tests once |
| `npm run test:watch` | Watch for changes and rerun tests |
| `npm run lint` | Run ESLint across the repository |
| `npm run typecheck` | Type-check the frontend and backend |
| `npm run check` | Run linting, type checking and tests |

See [PLAN.md](PLAN.md) for architecture decisions and implementation history.
