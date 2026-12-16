# Gear Tracker

Inventory and check-out/check-in tracking for a camera rental company.
Staff scan QR/NFC tags on gear when it leaves and returns, so the office always knows what is out, with which client, and what is missing.

## Repo layout
- `apps/mobile`: Expo (React Native) app for iOS and Android. Used at the counter.
- `apps/web`: Next.js admin site for the office. Items, labels, reports.
- `packages/shared`: shared TypeScript types and validation (zod).
- `db/`: Drizzle schema and SQL migrations for Neon Postgres.
- `docs/`: `SPEC.md` (what to build) and `TASKS.md` (build order and prompts).

## First-time setup
1. Install Node 22.13+, pnpm 12.27+, and the Neon CLI.
2. `pnpm install`
3. Create/use a Neon development branch named `dev`; keep production data on the production branch.
4. Keep Neon variables server-side in ignored `.env.local` files. The CLI can pull the checked-out branch's variables; the Next.js app uses `apps/web/.env.local` and also needs a generated `NEON_AUTH_COOKIE_SECRET`.
5. Apply Drizzle migrations only to the `dev` branch with `corepack pnpm db:migrate`. The command loads server-side settings from `apps/web/.env.local` and refuses to run unless `NEON_BRANCH=dev`.
6. Read `AGENTS.md`, then start at Task 1 in `docs/TASKS.md`.

## Invite-only access
Protected APIs require a signed-in user with an active `admin` or `staff` profile. The first admin must already exist in Neon Auth; create that profile on the dev branch with `corepack pnpm db:create-admin <email>` after applying migrations. Admins can create staff profiles for existing Neon Auth users and deactivate or reactivate staff profiles through the admin API.

## Run the apps
- Web: `pnpm --filter @gear/web dev`
- Mobile: `pnpm --filter mobile start` (open the Expo QR code in Expo Go; native NFC will later require a development build).

The Next.js API in `apps/web` is the only application component that connects to Neon Postgres. The mobile app and web UI call that API. Neon Auth handles sign-in; API routes enforce session and role checks.
