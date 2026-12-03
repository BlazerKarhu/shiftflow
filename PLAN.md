# ShiftFlow implementation plan

ShiftFlow will help cleaning supervisors handle unexpected absences and fill affected shifts without introducing scheduling conflicts.

## Stack and architecture

Use Vue 3 single-file components with Composition API, Vite, strict TypeScript, Tailwind CSS and native fetch. Use standalone Fastify, strict TypeScript, Zod request validation, and SQLite through Kysely and better-sqlite3. Use a single root npm manifest and lockfile, ESLint, vue-tsc, Vitest and concurrently.

Keep frontend code in `frontend/`, backend code in `backend/`, and scheduling types in `shared/types/`. In development, Vite proxies `/api` to Fastify. One production Node.js process serves the built frontend and API on the same origin. Development uses Node.js 24 native TypeScript watch mode. The production compiler rewrites relative TypeScript imports to JavaScript. Separating Fastify app creation from the HTTP listener lets tests use `inject()`.

## Phases

1. **Foundation, implemented.** Configure development, production and quality commands. Add a Finnish starter page and an integration-tested health endpoint.
2. **Domain and database, implemented.** Verified prebuilt better-sqlite3 on Node.js 24 and Windows x64. Added the initial Kysely migration, a fixed fictional demo dataset, and isolated tests for scheduling rules and SQLite constraints.
3. **Backend, implemented.** Added validated Fastify routes, transactional absence and assignment changes, isolated demo sessions and reset. Integration tests cover the workflow, conflicting assignments, validation, expiry and isolation.
4. **Frontend, implemented.** The Finnish dashboard shows staffing counts and employee availability, and supports absence registration, replacement selection and reset. Verified the workflows, empty replacement state and network retry in Edge at desktop and mobile widths.
5. **Delivery, locally verified and configured for Render.** The production server serves the dashboard and built assets. A production smoke test verified absence registration, replacement assignment, the shift with no eligible replacement, and reset. The Render Blueprint configures one Free web service in Frankfurt. Connecting a Git repository to Render, deploying and checking the public URL in an external browser remain pending.

## Decisions and limitations

The database stores UTC Unix milliseconds. Business dates use Europe/Helsinki and user-facing dates use Finnish day-month-year formatting (`1.12.2026`). The fixed fixture uses the UTC+02:00 offset for that Helsinki date. Shift and absence intervals are half-open. Adjacent shifts are allowed, and adjacent availability windows can cover a shift together. Assigned employee IDs determine staffing. Travel time between sites is outside the demo scope.

Each demo session uses a separate in-memory database with a single connection, so assignment checks and writes serialize within the session. A process holds at most 100 sessions, and session access expires after 30 idle minutes. Restarts clear all sessions. The dashboard keeps the token in browser session storage so reloads of the same tab retain their demo data.
