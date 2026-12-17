# College Secret Santa

A small, mobile-friendly web app for running a college staff Secret Santa.
Each participant scans one shared QR code, verifies their identity with a
registered email or mobile number, and picks a mystery box that reveals the
number of the physical gift they should collect.

The server guarantees:

- nobody can pick the gift they brought
- each gift goes to exactly one participant
- each participant picks exactly once
- a choice is rejected if it would leave a later participant with no valid gift
- participants can never see who owns any gift

## Tech stack

- **Frontend:** React + Vite + TypeScript + Tailwind CSS (`client/`)
- **Backend:** Node.js + Express + TypeScript (`server/`)
- **Database:** PostgreSQL + Prisma (`server/prisma/`)
- **Shared types:** `shared/types/`

## Prerequisites

- Node.js 20+
- PostgreSQL 14+ (or Docker for the bundled compose file)

## Local setup

```bash
npm install
cp .env.example server/.env      # then edit values

# Start PostgreSQL (uses Docker; port 5433)
npm run db:up

# Apply migrations and load dummy data + the admin account
npm run db:migrate -w server     # first run: use `npm run db:dev -w server` if schema changed
cd server && npx tsx prisma/seed.ts

# Run both apps (server :3000, client :5173 with /api proxy)
npm run dev
```

Participant page: http://localhost:5173/
Admin page: http://localhost:5173/admin (redirects to /admin/login)

Demo seed credentials (dummy data only):

- Admin: `admin` / value of `ADMIN_PASSWORD` in `server/.env`
- Email-verified demo participants: `staffN@example.edu` (N = 1..15, odd N only)
- Mobile-verified demo participants: `9198765432NN` (see seed output)

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `SESSION_SECRET` | Long random string for signing session cookies |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | First admin account, used by the seed script only |
| `PUBLIC_BASE_URL` | Base URL baked into the admin QR code (e.g. `https://santa.example.edu`) |
| `NODE_ENV` | `production` enables secure cookies |
| `PORT` | API port, default 3000 |

## Database commands

```bash
npm run db:up                 # start Postgres via docker compose
npm run db:dev -w server      # create/apply a dev migration
npm run db:migrate -w server  # apply existing migrations (production-safe)
npm run db:seed -w server     # seed admin + demo event (no-op if event exists)
npm run db:reset -w server    # WIPE the database, re-migrate and reseed
```

## Tests

```bash
npm test    # vitest: matching unit tests + API integration tests
```

Integration tests run against a separate `secret_santa_test` database on the
same Postgres instance; it is created automatically.

## Production build

```bash
npm run build            # builds server bundle + client bundle
cd server && npm start   # serves API and client/dist on PORT
```

Deploy as a single Node service + managed PostgreSQL. Set `NODE_ENV=production`,
a strong `SESSION_SECRET`, and `PUBLIC_BASE_URL` so the admin QR code points at
the public URL. Sessions are stored in Postgres (`session` table); cookies are
HTTP-only, same-site lax, secure in production.

### Vercel

`vercel.json` defines a two-service project: `client` (Vite, public on `/*`)
and `server` (Express serverless function, public on `/api/*`). The server
service's entrypoint is `server/index.ts`, which exports the app without
listening.

Before deploying:

1. Provision managed PostgreSQL (e.g. Neon, or Postgres from the Vercel
   Marketplace) — Vercel does not host databases.
2. Set environment variables in the project: `DATABASE_URL` (prefer the
   provider's pooled connection string for serverless), `SESSION_SECRET`, and
   `PUBLIC_BASE_URL` (the project's production domain, used for the QR code).
3. Run migrations against that database once, e.g.
   `DATABASE_URL=... npx prisma migrate deploy` from `server/`, then seed the
   admin account with `DATABASE_URL=... ADMIN_USERNAME=... ADMIN_PASSWORD=... npx tsx prisma/seed.ts`.

Caveats under serverless: rate limiting is in-memory per function instance
(softer than a single-node deployment), and each request opens short-lived DB
connections — use a pooled `DATABASE_URL`.

## Running the event

1. Admin signs in at `/admin`.
2. Add departments, then participants (manually or via CSV import on the Import tab).
3. On **Run event**, press **Run validation** — fix any reported issues.
4. Print the QR code shown there (generate it only after the production URL is final).
5. Press **Start**. Participants scan the code, pick their name, verify, and choose a box.
6. Monitor progress on the Dashboard; **Pause**/**Resume** if corrections are needed.
7. When everyone has picked (status becomes COMPLETED) or the event is over,
   export results on the Results tab and press **Close**.

CSV format:

```csv
name,department,verification_method,email,mobile,gift_number
Arun Kumar,Computer Science,EMAIL,arun@example.edu,,G-01
Priya S,Electronics,MOBILE,,919876543210,G-02
```

Rules: each participant picks exactly one of EMAIL or MOBILE; the matching
column must be filled and the other left empty; gift numbers must be unique.

## Resetting between events

`npm run db:reset -w server` wipes the dev database and reseeds demo data.
For production, prefer deleting the event data through the database directly —
there is intentionally no "delete event" admin endpoint.

## Security notes

- Registered-value matching is a basic identity check, not proof of ownership —
  anyone who knows a colleague's registered email/mobile could impersonate
  them. Acceptable for a casual event; add OTP later if stronger assurance is
  needed.
- Gift ownership and results are only exposed on admin endpoints.
- Login and verification endpoints are rate-limited.
- All selection logic runs inside a database transaction that locks the event
  row; unique constraints are the final backstop.
