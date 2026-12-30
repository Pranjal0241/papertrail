# PaperTrail

PaperTrail is a small order-tracking app for a document-services desk (police certificate, apostille, fingerprinting). It does three jobs:

- **Ops order desk** — every order with its working-day due date and a Late / At risk / On track / Delivered flag, one-step stage moves, holds with a required reason, and a full what / when / who history.
- **Customer status page** — reference + email lookup that explains where an order is in plain words, without leaking anything internal.
- **Today's list (Part 2)** — "I have time for 10 orders; which 10 should I work on?" with the reason for every pick spelled out.

"Today" is fixed at **Monday 11 January 2027** so everybody sees the same numbers.

**Live demo:** <https://papertrail-coral.vercel.app> — hosted free on Vercel + Turso with the same sample data and the same fixed “today”.

---

## 1. Run it

Needs Node.js 22 (built and tested on Node 22.17) and npm. From a fresh clone, these **three commands** install, set up the database, run the test suite and start the app:

```bash
npm install
npm run setup
npm run dev
```

Open <http://localhost:3000> — it redirects to `/orders`.

| Command | What it does |
| --- | --- |
| `npm test` | Re-runs all 101 tests against a throwaway SQLite database (never touches your data). |
| `npm run db:reset` | Wipes and re-seeds `prisma/dev.db` from `orders.json`. |
| `npm run build` / `npm start` | Production build / serve locally. |
| `npm run start:prod` | Self-hosted start on a machine with a persistent disk: syncs the schema, seeds only if the database is empty, then serves the built app (not used on Vercel). |
| `npm run db:init-turso` | One-off setup for the hosted Turso database: creates the schema if missing and seeds only when empty (never wipes existing orders). |

- `npm install` also generates the Prisma client (`postinstall`).
- `npm run setup` generates the client, creates the SQLite schema (`prisma db push`), seeds the 12 sample orders from `orders.json`, and finishes by running the 101-test suite so you know the install is sound.
- `.env` is committed on purpose so there is nothing to configure: `DATABASE_URL="file:./dev.db"` and `APP_TODAY="2027-01-11"`.
- **Windows / PowerShell:** if the execution policy blocks `npm.ps1`, use `npm.cmd` / `npx.cmd` (e.g. `npm.cmd run dev`) or `cmd /c "npm run dev"`. The `curl` examples below are bash syntax; Git Bash, WSL or macOS/Linux run them as-is.

To see a different day, change `APP_TODAY` in `.env` (one place) and run `npm run db:reset` if you want the seed summary reprinted.

### Deployed copy (Vercel + Turso)

The live app runs on Vercel's free Hobby plan. Vercel's serverless filesystem is temporary, so the hosted copy cannot keep a SQLite file; it uses [Turso](https://turso.tech) (hosted SQLite/libSQL, free Starter plan) through Prisma's libSQL driver adapter instead.

- **Same schema, two databases.** `src/server/db.ts` uses the libSQL adapter when `TURSO_DATABASE_URL` is set (on Vercel) and plain SQLite locally and in tests. `tests/setup-env.ts` deletes the `TURSO_*` variables so tests can never reach the hosted database, and local development keeps using `prisma/dev.db`.
- **Vercel settings:** framework Next.js, Node.js 22.x, and environment variables `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` (injected by the Vercel Turso integration) plus `APP_TODAY=2027-01-11`.
- **One-off database setup:** Vercel does not run `start:prod`, so the schema and sample data were applied once from a laptop: `vercel link`, `vercel env pull .env.local`, then `npm run db:init-turso`. The script creates the tables from `prisma/turso.sql` if they are missing and seeds only when there are no orders, so it is safe to re-run.
- **Redeploy:** push to `main` on GitHub — the Vercel project is connected to the repo, so production redeploys automatically — or run `vercel --prod --yes` from the project root.

To deploy your own copy: create a Vercel project, install the Turso integration (it adds the two `TURSO_*` variables), set `APP_TODAY`, pull the variables into `.env.local`, run `npm run db:init-turso` once, then `vercel --prod`. `.env.local` is git-ignored; delete it after setup if you want local `npm run dev` to keep using `prisma/dev.db` instead of the hosted database.

## 2. What's in the app

| Page | What it is for |
| --- | --- |
| `/orders` | **Order desk.** All orders, most urgent first; status chips double as filters (All, Late, At risk, On track, Delivered, On hold) and so do stage pills; filters live in the URL (`/orders?status=LATE`, `/orders?stage=ON_HOLD`). Type your name under **Working as** once (kept in `localStorage`, no login). Each row offers only the legal actions: **Move to …** (one step), **Put on hold…** (needs a reason) or **Take off hold**, and links to the order's page. |
| `/orders/[reference]` | **Order detail.** Due date, status, days late/left, stage since, received date, customer `neededBy` and whether it pulls planning earlier, hold reason (with an explanation for the PT-1009 placeholder), duplicate warning, the action panel and the **history timeline**: what changed, when, who. |
| `/shortlist` | **Today's list (Part 2).** The top 10 (or any capacity 1–50) open orders in rank order, each with the ranking reason and next step; orders outside the list stay visible below. Explains the ranking rule in the sidebar. |
| `/track` | **Customer status page.** Enter the reference and email from the confirmation; shows plain-language progress, a five-step timeline, the target date and an apology if past target. |
| `/` | Redirects to `/orders`. Unknown references and pages show a 404 page. |

### How the rules are enforced

All the rules live in one pure function, `applyTransition` in [`src/lib/orders.ts`](src/lib/orders.ts). The API routes, the UI and the tests all go through it, so they cannot disagree:

- Every change needs a non-empty **actor** name (trimmed, up to 80 characters). This is an audit label, not authentication — the brief asked for a typed name, no login.
- Stages advance **one step at a time**: `RECEIVED → DOCS_CHECKED → SUBMITTED → ISSUED → DELIVERED`. There is no "skip" or "back" action; unknown actions are rejected with `UNKNOWN_ACTION`.
- **Hold** works from any stage except `DELIVERED` and requires a non-empty reason (up to 300 characters). **Advance** is refused while an order is on hold. **Release** returns the order to the stage it left from (`heldFrom`).
- `DELIVERED` is final: no advance, no hold, no release.
- Each transition carries the stage the screen was showing (`expectedStage`, optional in the API). If the order has changed since, the server answers `409 STALE_ORDER`; the UI then refreshes the row and keeps the explanation on screen, so a double-click cannot move an order twice.
- Every accepted change writes one `HistoryEvent`: type, from/to stage, reason, actor, note and the date it happened (`APP_TODAY`). Rejected calls write nothing.
- Input errors are `400`, unknown orders `404`, rule conflicts `409`; error bodies are always `{ "error": { "code", "message" } }`.

Due dates, statuses and the shortlist follow the brief:

- **Working days** are Monday–Friday. Public holidays are ignored because no holiday calendar was supplied; [`HOLIDAYS`](src/lib/calendar.ts) is an empty `Set` that every date calculation accepts, so dates can be added later in one place.
- **Day 1** is the first working day *after* `receivedOn`; the due date is the 10th (police certificate), 7th (apostille) or 3rd (fingerprint) working day. A weekend receipt starts counting on Monday.
- **Late** = today is after the due date and the order is not delivered. **At risk** = not late, not delivered, and due today or within the next 2 working days. Everything else open is **On track**. **Delivered** orders are never late or at risk. Holds do **not** pause the clock.
- **Customer view** is built by `buildCustomerView` in [`src/lib/customer.ts`](src/lib/customer.ts), which returns an explicit allow-list of fields (reference, name, service label, headline, message, five steps, target date, on-hold/delivered/past-target booleans, last-updated date) — never a raw order row. A wrong reference and a wrong email get the identical `404` message, hold reasons are replaced by a generic pause message, and staff names, needed-by dates, internal stage codes and history never reach the page.

## 3. API

| Method and path | Purpose |
| --- | --- |
| `GET /api/orders` | All orders, most urgent first. Optional `?status=LATE\|AT_RISK\|ON_TRACK\|DELIVERED` and `?stage=RECEIVED\|DOCS_CHECKED\|SUBMITTED\|ISSUED\|DELIVERED\|ON_HOLD`. |
| `GET /api/orders/:reference` | One order plus its history, oldest first. Reference is trimmed and case-insensitive. |
| `POST /api/orders/:reference/transitions` | Body: `{ "action": "advance" \| "hold" \| "release", "actor": "…", "reason"?: "…", "expectedStage"?: "…" }`. Returns the updated order view and the history event. |
| `POST /api/status` | Customer lookup: `{ "reference": "…", "email": "…" }` → customer-safe view only. |
| `GET /api/shortlist` | Part 2 ranking. Optional `?limit=1..50` (default 10). |

```bash
# List and filter
curl "http://localhost:3000/api/orders?status=LATE"
curl "http://localhost:3000/api/orders?stage=ON_HOLD"

# One order with its history
curl http://localhost:3000/api/orders/PT-1009

# Advance one step (actor always required; expectedStage guards a stale screen)
curl -X POST http://localhost:3000/api/orders/PT-1002/transitions \
  -H "content-type: application/json" \
  -d '{"action":"advance","actor":"Riya Sharma","expectedStage":"DOCS_CHECKED"}'

# Hold (reason required) and release
curl -X POST http://localhost:3000/api/orders/PT-1002/transitions \
  -H "content-type: application/json" \
  -d '{"action":"hold","actor":"Riya Sharma","reason":"Passport scan unreadable"}'
curl -X POST http://localhost:3000/api/orders/PT-1002/transitions \
  -H "content-type: application/json" \
  -d '{"action":"release","actor":"Riya Sharma","expectedStage":"ON_HOLD"}'

# Rule-breaking calls are rejected by the server and change nothing:
curl -i -X POST http://localhost:3000/api/orders/PT-1005/transitions \
  -H "content-type: application/json" -d '{"action":"advance","actor":"Riya"}'
# HTTP/1.1 409 Conflict
# {"error":{"code":"ALREADY_DELIVERED","message":"Delivered orders can't be moved."}}

curl -i -X POST http://localhost:3000/api/orders/PT-1002/transitions \
  -H "content-type: application/json" -d '{"action":"hold","actor":"Riya"}'
# HTTP/1.1 400 Bad Request
# {"error":{"code":"REASON_REQUIRED","message":"A reason is required to put an order on hold."}}

# Customer status (wrong email or wrong reference → same 404)
curl -X POST http://localhost:3000/api/status \
  -H "content-type: application/json" \
  -d '{"reference":"PT-1001","email":"asha.menon@example.com"}'

# Part 2 shortlist
curl "http://localhost:3000/api/shortlist?limit=10"
```

Error codes you may see:

- **400** — `INVALID_JSON`, `INVALID_INPUT`, `UNKNOWN_ACTION`, `ACTOR_REQUIRED`, `ACTOR_TOO_LONG`, `REASON_REQUIRED`, `REASON_TOO_LONG`, `INVALID_STAGE` (bad `expectedStage` or filter), `INVALID_STATUS` (filter), `INVALID_LIMIT`, `MISSING_DETAILS`
- **404** — `ORDER_NOT_FOUND`
- **409** — `ALREADY_DELIVERED`, `ORDER_ON_HOLD`, `ALREADY_ON_HOLD`, `NOT_ON_HOLD`, `STALE_ORDER`, `MISSING_HELD_FROM`

## 4. Decisions where the brief or the data was unclear

1. **Public holidays.** The brief says working days are Monday–Friday and to ignore holidays, and no holiday calendar was given. So `HOLIDAYS` is empty and every calculation accepts a holiday set for later. A weekend receipt starts its clock on Monday (PT-1006 arrived Sat 2 Jan → Day 1 Mon 4 Jan → due Fri 15 Jan).
2. **Holds do not pause the due-date clock.** "Late = due date has passed and not delivered" has no exception for holds, so a held order keeps its flag — PT-1009 is both on hold and 3 working days late. A hold is shown as a separate state, not a status: the four flags stay Late / At risk / On track / Delivered.
3. **"At risk" is counted in working days.** Due today counts as At risk (not Late). The 2-day window skips weekends, so on a Friday an order due Tuesday is already At risk.
4. **`neededBy` is a planning hint, not a second target.** It never changes Late / At risk / On track (those follow the service target), but the ops pages show it and flag when it is earlier than the target, and Today's list brings the planning deadline forward to the earlier of the two. A `neededBy` that is missing, or earlier than `receivedOn` (a data error), is ignored for planning.
5. **PT-1009 arrived on hold with no reason.** It is kept on hold from Documents checked, stores the placeholder reason `No reason recorded at import`, and its import history note says so. The order page explains this; new holds always require a real reason. It can be released like any other held order.
6. **PT-1007 and PT-1008 look like the same order twice** (same name, email, service, received date and needed-by date). They are kept as two separate orders — never silently merged or dropped — and both are flagged "Possible duplicate of …". If you merge them by hand, you lose one; the safer default is to ask the customer first. Both still appear on Today's list.
7. **PT-1003's email arrived as `"Mei.Tanaka@Example.com "`.** It is normalised (trimmed, lower-cased) on import and the change is noted in its history. Customer lookups normalise the typed reference and email the same way, so `pt-1003` and any case of the email work.
8. **History for imported orders.** The source data only gives the current stage, so each order gets one `IMPORTED` event (actor `System (import)`, date = `receivedOn`, note = stage at import plus any data decisions). Every change made in the app adds an event with the typed actor, the configured today's date, and what changed. Step dates the app does not know stay blank on the customer timeline rather than being invented.
9. **Who did what.** The brief asks for a typed name and no login: "Working as" is saved in the browser and sent with each call; the server requires a non-empty name (max 80 chars) and records it. It is an audit label, not security.
10. **Dates are calendar dates.** Stored as ISO `YYYY-MM-DD` strings and handled in UTC for arithmetic, so time zones and daylight saving can never shift a due date. "Today" for every in-app change is the configured `APP_TODAY`, never the wall clock.
11. **What "today" shows for the sample data** (Mon 11 Jan 2027):

| Ref | Service | Received | Due | Stage | Status |
| --- | --- | --- | --- | --- | --- |
| PT-1001 | Police certificate | 2026-12-24 | 2027-01-07 | Submitted | **Late** (2 working days late) |
| PT-1002 | Apostille | 2026-12-31 | 2027-01-11 | Documents checked | **At risk** (due today) |
| PT-1003 | Fingerprinting | 2027-01-07 | 2027-01-12 | Received | **At risk** (1 working day) |
| PT-1004 | Police certificate | 2027-01-04 | 2027-01-18 | On hold (from Received) | On track |
| PT-1005 | Apostille | 2026-12-21 | 2026-12-30 | Delivered | Delivered |
| PT-1006 | Police certificate | 2027-01-02 | 2027-01-15 | Submitted | On track |
| PT-1007 | Fingerprinting | 2027-01-08 | 2027-01-13 | Received | **At risk** (needs it 12 Jan) |
| PT-1008 | Fingerprinting | 2027-01-08 | 2027-01-13 | Received | **At risk** (needs it 12 Jan) |
| PT-1009 | Police certificate | 2026-12-23 | 2027-01-06 | On hold (from Documents checked) | **Late** (3 working days late) |
| PT-1010 | Apostille | 2026-12-30 | 2027-01-08 | Issued | **Late** (1 working day late) |
| PT-1011 | Police certificate | 2027-01-08 | 2027-01-22 | Received | On track (needs it 14 Jan) |
| PT-1012 | Fingerprinting | 2027-01-05 | 2027-01-08 | Documents checked | **Late** (1 working day late) |

Counts: Late 4, At risk 4, On track 3, Delivered 1 — with 2 of the open orders on hold. Ops list order: PT-1009, PT-1001, PT-1010, PT-1012, PT-1002, PT-1003, PT-1007, PT-1008, PT-1006, PT-1004, PT-1011, PT-1005.

## 5. Part 2 — which 10 of 40 open orders to work on

Today's list (`/shortlist`, `src/lib/shortlist.ts`) ranks every open order and takes the top N (default 10).

Each order gets a planning deadline: the earlier of its service target date and a usable customer needed-by date (ignored if missing or before the order date). Earliest deadline first; ties go to the order that has been in its current stage longest, then reference. On-hold orders rank after all workable orders and only fill spare capacity, because they cannot move until released.

One bad pick: rank 1 on the sample data is PT-1001, which sits in Submitted waiting on the issuing authority. The rule treats every order as equal effort, so a slot spent chasing it may not move it. And if there were 10 or more workable orders, a blocked late order like PT-1009 would fall off the list entirely.

Before building more I'd ask the ops lead: what counts as "working on" an order, and how long does each step take? Does chasing Submitted or Issued orders actually help? Is `neededBy` reliable enough to outrank the service target? Should held orders compete for slots?

## 6. New tools I learned

Two tools were new to me: **Prisma** (schema, `db push`, and its typed client over SQLite) and **Vitest** (the test runner). TypeScript, React, Next.js, Tailwind, Zod and SQLite I had used before.

**How I learned them:** the official Prisma SQLite quickstart and schema reference, the Next.js + Prisma guide, and Vitest's config and `globalSetup` docs. I started with the smallest useful spike — schema → `prisma db push` → seed script → pure domain tests — before touching the UI, and added Vitest's throwaway test database once the first test passed.

**The confusing thing:** Prisma's major versions and file layout. The CLI I installed is 6.19.3, while current docs and videos often describe Prisma 7+ (a `prisma.config.ts` file and the newer `prisma-client` generator). On 6.x the generated client is still `prisma-client-js`, `DATABASE_URL` comes from `.env`, and `file:./dev.db` is resolved relative to `prisma/schema.prisma` — so the database appears at `prisma/dev.db`, not in the project root where I first looked for it. Two smaller snags that cost real time: Vitest 5 loads `vitest.config.ts` as CommonJS unless it is named `.mts` (or the package is ESM), and a `tsx` script does not load `.env` the way Next.js does, so `prisma/seed.ts` calls `process.loadEnvFile()` to make `APP_TODAY` behave the same in `npm run db:reset`.

## 7. How I used AI

**What it did.** I used an AI coding agent (OpenCode with DeepSeek V4.1 Flash) as a pair programmer. It wrote the first draft of most of the code and tests from my brief and the decisions above — Prisma schema, domain rules, API routes, seed script, UI components and the first test suite — and drafted this README. I chose the stack, set the rules and open-question decisions, reviewed every file, and kept the work in small commits (see `git log`).

**What I checked.**

- Ran the 101 tests, `tsc --noEmit` and `next build` after each stage, and kept them passing at the end.
- Walked every page in a browser: status/stage filter combinations and the empty state, moving an order, a hold rejected for an empty reason and retried with one, releasing a hold, stale-order handling with a second tab moving the same order, the delivered order (no actions), the 404 page, shortlist capacities 5/10 and a nonsense limit, and customer lookups with the right email, a wrong email, odd capitalisation and an on-hold order.
- Sent direct API calls to confirm rule-breaking requests get `400`/`409` and leave the order and its history untouched, and that a successful move persists and appears in history.
- Recalculated the sample data by hand (working days, due dates, status counts, the top-10 order) and compared with the seed output, the pages and the tests.
- Checked the live Vercel + Turso deployment: all pages and APIs, a real stage change that persisted and appeared in history, a proper stale-screen 409, the rule rejections (`409`/`400`/`404`), and the customer page's privacy (no hold reason, no email, identical 404s).

**What the AI got wrong (and I changed).** The first draft of a customer-timeline test expected an apostille received Tuesday 4 January to be due Tuesday 12 January. Counting working days (5, 6, 7, 8, 11, 12, 13) shows Day 7 is Wednesday 13 January: the code was right and the test expectation was wrong, so I corrected the expectation to 2027-01-13 and kept the hand count in a comment. Browser checking also caught copy and layout slips it had written — lowercase stage names in "Take off hold, back to received", a duplicate warning that broke "PT-1008" across two lines, the import history note repeating its own title, two "Delivered" badges on a delivered order — and I fixed each. Two configuration problems were also fixed: the Vitest config rename to `.mts` and the Next.js output-tracing warning caused by a parent-folder lockfile.

## 8. Tests

`npm test` → **101 tests in 7 files, all passing** (about 6 seconds).

- **Unit** — `tests/calendar.test.ts` (working-day maths, weekend and holiday behaviour, due dates for the sample orders), `tests/orders.test.ts` (every transition rule, immutability, expectedStage guard, status edge cases), `tests/customer.test.ts` (allow-listed fields, hidden hold reason, honest step dates), `tests/shortlist.test.ts` (ranking on the sample data, needed-by handling, capacities, reasons and next steps), `tests/import-orders.test.ts` (normalisation and data decisions), `tests/format.test.ts` (fixed-English date wording).
- **API** — `tests/api.test.ts` calls the real route handlers against a throwaway SQLite database (`prisma/test-integration.db`, wiped before and after the run): list/filter, detail, valid moves, rejected moves (all leave data untouched), history records, customer privacy, shortlist, seed repeatability, and a genuinely concurrent double-click (`Promise.all` → one `200`, one `409`, one history event).

The browser flows are not automated; they were checked by hand as described above.

## 9. Project layout

```
orders.json            the sample data, exactly as supplied (never edited)
prisma/schema.prisma   Order + HistoryEvent models (SQLite, ISO date strings)
prisma/seed.ts         entry point for npm run setup / npm run db:reset
prisma/turso.sql       table SQL for the hosted Turso database (generated from schema.prisma)
scripts/seed-if-empty.ts  first-boot seed for self-hosted deployments (never wipes existing data)
scripts/init-turso.ts  one-off Turso schema + empty-only seed (npm run db:init-turso)
src/lib/               pure, framework-free rules
  dates.ts calendar.ts   ISO date + working-day maths, empty HOLIDAYS set
  orders.ts              applyTransition (single rule engine), status, due dates, history text
  customer.ts            allow-listed customer view
  shortlist.ts           Part 2 ranking + plain-English reasons
  import-orders.ts       normalisation and import notes for orders.json
  config.ts              APP_TODAY default, stages, services, labels
  format.ts client-api.ts use-actor.ts
src/server/            Prisma client, seeding, order service, HTTP helpers
src/app/api/           REST routes
src/app/               pages: /orders, /orders/[reference], /shortlist, /track
src/components/        header, badges, order actions, list, shortlist rows, customer card
tests/                 Vitest unit and API tests
docs/video-script.md   outline used for the 3–5 minute walkthrough
```

## 10. Unfinished, next steps and time spent

**Left out deliberately (scope):**

- No accounts or login — the brief asked for a typed name, so the actor is an audit label from `localStorage`; anyone can type any name.
- No holiday calendar UI — holidays are ignored as instructed; `HOLIDAYS` in `src/lib/calendar.ts` is the single place to add dates.
- Orders only arrive by seeding from `orders.json`; there is no create, edit, delete or import screen, and `npm run db:reset` intentionally wipes everything.
- Duplicates are flagged, never merged — that needs a person to confirm with the customer.
- SQLite locally and Turso (SQLite-compatible libSQL) in the hosted demo, with the schema applied by `prisma db push` / a checked-in SQL script instead of migration history; a service with real traffic would want Postgres and `prisma migrate`.
- The customer lookup has no rate limiting or lockout; it also shows two demo logins on `/track` so a reviewer can try it without reading `orders.json`.

**Next steps if this went further:**

- Add a "worked on" event with an outcome, so Today's list can learn whether effort actually moves an order, and keep a contact/chase log on each order.
- Real users/roles, a holiday table, a duplicate-merge flow after customer confirmation, and email notifications when the stage changes.
- Postgres + Prisma migrations for a real production database, live refresh so a second ops person sees changes without reloading, and Playwright tests for the browser flows (including the stale-screen and double-click cases).
- A proper import screen with a validation preview, replacing the destructive reset.

**Rough time spent:** about 3 hours in one sitting — ~25 minutes reading the brief and planning, ~60 minutes on the domain rules, API and tests, ~45 minutes on the UI and browser checking, ~20 minutes on the README and video prep. The commit history shows the increments.
