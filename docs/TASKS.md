# Build order and Codex prompts

Work one task at a time, one branch and PR per task. Start every Codex session with:
"Read AGENTS.md and docs/SPEC.md. Do only the task below. Stop when its acceptance criteria are met."

## Task 1: Workspace
Prompt: Complete the pnpm monorepo workspace. Keep the existing Neon auth, schema, and API implementation unchanged. Add `apps/mobile` as a blank Expo + TypeScript + Expo Router app showing “Gear Tracker”; keep `apps/web` and `packages/shared` working, and make `@gear/shared` importable by both apps. Add root typecheck, lint, and test scripts, basic ESLint and a placeholder test per package, and a GitHub Actions pull request workflow. Use pnpm only.
Done when: `pnpm install --frozen-lockfile`, `pnpm -r typecheck`, `pnpm -r lint`, and `pnpm -r test` pass; the web app starts; the mobile app starts and shows the blank home screen.

## Task 1b: Invite-only access
Prompt: Deny all protected API access unless the Neon Auth session has an active `profiles` row with an `admin` or `staff` role. Keep `/api/auth` public for auth flows, remove the public sign-up UI, and keep sign-in. Add a migration for `profiles.active`, an admin-only API for creating and deactivating staff, and a one-time `pnpm db:create-admin <email>` bootstrap script for an existing Neon Auth user. Run migration and admin scripts only when `NEON_BRANCH=dev`.
Done when: tests prove no-profile and inactive users receive 403, staff receive 403 on admin routes, and an unlisted signed-in account cannot read protected API data. All account creation is admin-only.

## Task 1c: Admin creates staff logins
Prompt: Add an admin-only API route and simple web pages to create Neon Auth logins with generated temporary passwords, list staff profiles, and deactivate or reactivate staff. Require both an active app admin profile and Neon Auth's own `admin` role to create logins; created auth users must retain the normal Neon `user` role. Roll back the auth login if profile creation fails. Keep all verification on Neon `dev` with public sign-up disabled.
Done when: an admin can create a staff or app-admin profile; the one-time password is not logged or persisted; duplicate emails give a clear error; non-admin and Neon non-admin callers get 403; profile insert failure removes the new Neon Auth login; and creation succeeds on `dev` while sign-up is disabled. Explain that Neon admin privileges belong only to the owner and whether password change can be forced.

## Task 2: Check-out and check-in
Prompt: Review `db/schema.ts` and the ordered migrations under `db/migrations/`. Implement transactional server functions called only by Node.js Next.js API routes at `/api/jobs/check-out` and `/api/jobs/check-in`. Every route must call `requireApiAccess`. Each operation updates `job_items`, `items.status`, `jobs.status` and `scan_log` atomically, is idempotent on `(client_event_id, item_id)`, and raises a readable error naming the client when an item is already out. Check-out is all-or-nothing. Missing requires a note, sets the item to lost, and a job closes only when no items remain out. Add real Neon dev integration coverage using made-up data.
Done when: `pnpm db:test-operations` passes with the dev database guard; it covers competing check-outs, retries, rollback after writes, required missing notes and the 15-out/14-back acceptance scenario in SPEC section 13. Test-created scan history is append-only and must be clearly labeled rather than deleted.

## Task 3: Shared package
Prompt: In `packages/shared`, generate TypeScript types from the database, and add zod schemas for job creation and scan events.
Done when: both apps import from `@gear/shared`.

## Task 4: Login and roles (mobile and web)
Prompt: Use Neon Auth (managed Better Auth) for email sign-in, with auth code kept in one small module. Accounts are created only by an authorized admin; do not add public sign-up. Add the auth proxy in Next.js route handlers. The API checks the session and role on every protected route. Mobile sends the bearer session/token to the API. Staff see the counter screens; admin also sees the admin pages on web.
Done when: admin-created accounts can sign in, sign out and restore their session; a wrong password shows a plain error; a staff user cannot reach admin pages; and an admin-created test user can sign in and be read back as the current user.

## Task 5: Items, kits, clients (web)
Prompt: CRUD pages for items, kits and clients with search, plus CSV import of items (preview first, reject duplicates, report errors per row). Keep photo handling behind the storage interface (`createUploadUrl`, `getViewUrl`); select and implement a storage provider at this task.
Done when: importing 50 items from CSV works and shows each new asset tag.

## Task 6: Label printing (web)
Prompt: Select items or kits and generate a PDF sheet of labels, each with a QR code of the asset tag, the readable tag and the item name. Support 50x25mm and 40x20mm sizes. Use a client-side PDF library.
Done when: a printed test label scans with a phone camera from 30 cm and 15 cm.

## Task 7: Mobile scanner component
Prompt: A reusable scanner that reads QR through the camera and NFC through `react-native-nfc-manager`. It returns a resolved item or kit, vibrates and plays a sound on success, and shows a clear message for unknown codes. Debounce repeated scans of the same code.
Done when: works on one real iPhone and one real Android phone using a dev build.

## Task 8: Send out flow (mobile)
Prompt: Build the Send out screens from SPEC section 8.3 using the scanner. Call `check_out_items`.
Done when: sending out a kit adds all its items, and scanning an item already out shows who has it.

## Task 9: Check in flow (mobile)
Prompt: Build the Check in screens from SPEC section 8.4, including Damaged (photo and note) and Missing (note required), and closing the job.
Done when: returning 14 of 15 items leaves the job open with the exact missing item shown in red.

## Task 10: What's out and item detail
Prompt: Build the What's out list with overdue first and search, plus the item detail screen with scan history. Add the same dashboard to the web app.
Done when: the answer to "who has this camera right now?" is reachable in two taps.

## Task 11: Offline queue
Prompt: Cache items, kits, clients and open jobs in SQLite. Queue every scan and job change locally with a `client_event_id`, sync when online with retry and backoff, and show a small "3 waiting to sync" indicator. Flag conflicts for admin review.
Done when: the full acceptance test in SPEC section 13 passes with one phone in airplane mode.

## Task 12: Reports and polish
Prompt: Reports for items missing, overdue jobs, utilisation per item and manual check-ins. Empty states, loading states and error messages for every screen.
Done when: a non-technical person can complete send out and check in without help.

## Task 13: Pilot
Not for Codex. Label 50 real items, run alongside the diary for two weeks, collect problems, fix the top five.
