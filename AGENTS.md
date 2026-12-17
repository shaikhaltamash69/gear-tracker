# AGENTS.md

## Project
Gear Tracker is an inventory system for a camera rental house. The core problem: gear goes out on shoots to many clients and does not always come back complete, and nobody can say who has what. Read `docs/SPEC.md` before any work.

## Stack
- Monorepo with pnpm workspaces.
- `apps/mobile`: Expo + React Native + TypeScript, Expo Router, `expo-camera` for QR, `react-native-nfc-manager` for NFC (needs a dev build, not Expo Go), SQLite (`expo-sqlite`) for the offline queue.
- `apps/web`: Next.js (App Router) + TypeScript + Tailwind.
- Backend: Neon Postgres, Neon Auth (managed Better Auth), and a Next.js API layer in `apps/web`.
- Both apps call the API. Only server-side API code can access `DATABASE_URL`; never connect from the mobile app or browser.
- Use Drizzle ORM and `drizzle-kit` migrations under `db/migrations/`.
- Use Neon's HTTP driver for single-query reads. Use the WebSocket `Pool` helper in `apps/web/lib/db.ts` for interactive transactions; API routes using it must run in the Node.js runtime.
- Shared types and zod schemas in `packages/shared`.

## Commands
- `pnpm install`, `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`
- `pnpm --filter mobile start`, `pnpm --filter web dev`
- `pnpm db:generate` creates a Drizzle migration; `pnpm db:migrate` applies migrations to the configured development branch.

## Rules
1. The users are not technical. Every screen must be usable by someone in a rush. Large tap targets (min 48px), plain words ("Send out", "Check in", "Still out"), one main action per screen, no jargon.
2. Never change the database by hand. Every schema change is a new Drizzle migration in `db/migrations/`. Never edit an applied migration.
3. Every API route checks the Neon Auth session and the user's `admin` or `staff` role before accessing data. Database constraints also enforce business invariants. Never expose database credentials to a client.
4. Scanning must work offline. Writes go to a local queue and sync when online. Every scan event carries a client-generated `client_event_id` (UUID) so retries never create duplicates.
5. An item can be on only one open job at a time. This is enforced in the database (unique index), not only in the UI.
6. Never delete scan history. `scan_log` is append-only.
7. Keep functions small, add tests for business rules (check-out, check-in, double-booking, missing items).
8. No secrets in git. Use `.env`.
9. Do not add new dependencies without saying why in the PR description.

## Definition of done
Typecheck, lint and tests pass. The feature works on a real phone for mobile work. The acceptance criteria for that task in `docs/TASKS.md` are met. Update docs if behaviour changed.

## Ask the human before
Changing the data model in a way that drops or renames columns, adding paid services, or changing how login works.

## Neon branch safety
Development uses the Neon `dev` branch only. Never run migrations against the `main` or production branch without asking first. Keep `DATABASE_URL` and `DATABASE_URL_UNPOOLED` in server-only environment files; never use `EXPO_PUBLIC_` or `NEXT_PUBLIC_` for secrets.
