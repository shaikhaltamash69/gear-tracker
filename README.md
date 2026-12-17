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
5. Set `NEON_BRANCH=dev` and `DEV_DB_HOST` to the exact hostname from the Neon dev connection string in `apps/web/.env.local`. Apply Drizzle migrations only to dev with `corepack pnpm db:migrate`; the command checks both the branch marker and connection hostname and refuses mismatches.
6. Read `AGENTS.md`, then start at Task 1 in `docs/TASKS.md`.

## Invite-only access
Accounts are invite-only: an authorized admin creates each Neon Auth login and its Gear Tracker profile. Public sign-up is disabled. Protected APIs require a signed-in user with an active `admin` or `staff` profile. The first admin must already exist in Neon Auth; create that profile on the dev branch with `corepack pnpm db:create-admin <email>` after applying migrations. Set `DEV_DB_HOST` to the exact dev database hostname before running the script. Admins can create staff logins and deactivate or reactivate staff profiles.

## Run the apps
- Web: `pnpm --filter @gear/web dev`
- Mobile: `pnpm --filter mobile start` (open the Expo QR code in Expo Go; native NFC will later require a development build).

The Next.js API in `apps/web` is the only application component that connects to Neon Postgres. The mobile app and web UI call that API. Neon Auth handles sign-in; API routes enforce session and role checks.

Simple reads use Neon's HTTP driver. Code that needs interactive, multi-step transactions should use `getTransactionalDb()` in `apps/web/lib/db.ts`, backed by Neon's WebSocket `Pool`. Drizzle documents HTTP for single non-interactive queries and WebSockets for session and interactive transaction support ([driver guide](https://orm.drizzle.team/docs/connect-neon)).
