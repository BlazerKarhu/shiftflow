# ShiftFlow

ShiftFlow on siivousalan työnjohdolle tarkoitettu selaimessa toimiva demo. Sen tavoitteena on auttaa löytämään sijainen, kun työntekijä jää pois siivousvuorosta.

The Finnish dashboard shows the demo day's shifts, staffing counts, absences and employee availability. Supervisors can register an absence, review eligible replacements, assign a shift and reset their own demo session.

## Stack and prerequisites

The frontend uses Vue 3, Vite, TypeScript and Tailwind CSS. The backend uses standalone Fastify, TypeScript, Zod for request validation, and Kysely and better-sqlite3 for SQLite. ESLint, vue-tsc and Vitest provide local checks.

Use Node.js 24.16.0 or later within the 24.x line and npm. The npm scripts work on Windows and Linux. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` for the commands below.

## Install and develop

From the repository root, run:

```text
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies relative `/api` requests to Fastify on port 3000. You can also query http://127.0.0.1:3000/api/health directly.

To try the workflow, select Aino Usvalehto under **Kirjaa poissaolo** and confirm. In **Vuorot ilman tekijää**, open the 08.00 shift and assign Oskari Pilvipuro. The 13.00 shift stays open because no employee can take it. Select **Nollaa demo** to restore the starting schedule.

Each demo session starts with fictional data for 1.12.2026 in Helsinki. The API creates an in-memory SQLite database with eight shifts, two of them unstaffed.

## Demo API

Create a session with `POST /api/demo/sessions` and send its returned `sessionId` in the `X-Demo-Session` header for the other demo requests. Keep the token private to the visitor’s browser session.

| Method and path | Request or result |
| --- | --- |
| `POST /api/demo/sessions` | Returns a new session token and HTTP 201 |
| `GET /api/demo` | Returns the Finnish demo date, Helsinki time zone, staffing counts, employees with availability, and shifts |
| `POST /api/absences` | Takes `{ "employeeId": 1 }`, records a full-day absence, and returns the released shift IDs. Repeating the request returns the existing absence |
| `GET /api/shifts/:shiftId/replacements` | Lists all employees with eligibility and reasons for an open shift |
| `PUT /api/shifts/:shiftId/assignment` | Takes `{ "employeeId": 2 }` and assigns an eligible employee to the open shift |
| `POST /api/demo/reset` | Restores the original fixture for the current session and returns the updated dashboard data |

Use `Content-Type: application/json` when sending a body. Shift boundaries are UTC Unix milliseconds. Format them for display in `Europe/Helsinki`. API errors contain an `error.code` and a Finnish `error.message`. Ineligible assignments return HTTP 409 with `error.reasons`.

The server holds up to 100 sessions per process. A session expires after 30 minutes of inactivity, and expired sessions are reclaimed when accessed or when a new session is created. Restarting the process discards all demo sessions. Assignment rules allow adjacent shifts and omit travel time.

## Build and start

```text
npm run build
npm run start
```

Open http://127.0.0.1:3000. Fastify serves both the built frontend and the API. Set the `HOST` and `PORT` environment variables before startup to override the defaults of `127.0.0.1` and `3000`. Keep the `dist/frontend` and `dist/backend` directories together when running the build.

## Deploy the demo on Render

Push the source to a Git repository Render can access. In the Render Dashboard, create a **Blueprint** from that repository and apply `render.yaml`. The Blueprint provisions one Free Node.js web service in Frankfurt. Fastify serves the dashboard and API on the same origin, using the port supplied by Render.

Once the deploy is live, open the assigned `onrender.com` URL and check `/api/health` for `{"status":"ok"}`. Run the absence, replacement and reset workflow above in an external browser. Render Free services sleep after 15 minutes without traffic, and a process restart clears demo sessions.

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
| `npm run lint` | Lint TypeScript and Vue |
| `npm run typecheck` | Type-check the frontend and backend |
| `npm run check` | Run linting, type checking and tests |

See [PLAN.md](PLAN.md) for the remaining phases.
