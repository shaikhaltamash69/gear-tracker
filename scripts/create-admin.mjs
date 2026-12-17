import { neon } from "@neondatabase/serverless";
import { assertDevDatabase } from "./assert-dev-database.mjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: pnpm db:create-admin <existing-neon-auth-email>");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
try {
  assertDevDatabase({
    branch: process.env.NEON_BRANCH,
    databaseUrl,
    expectedHost: process.env.DEV_DB_HOST,
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : "Database safety check failed.");
  process.exit(1);
}

try {
  const sql = neon(databaseUrl);
  const created = await sql`
    WITH bootstrap_lock AS MATERIALIZED (
      SELECT pg_advisory_xact_lock(72026001::bigint)
    ), target_user AS MATERIALIZED (
      SELECT id, COALESCE(NULLIF(BTRIM(name), ''), email) AS full_name
      FROM neon_auth."user"
      CROSS JOIN bootstrap_lock
      WHERE lower(email) = ${email}
      LIMIT 1
    ), admin_slot AS MATERIALIZED (
      SELECT NOT EXISTS (
        SELECT 1 FROM profiles WHERE role = 'admin'
      ) AS available
      FROM bootstrap_lock
    )
    INSERT INTO profiles (id, full_name, role, active)
    SELECT target_user.id, target_user.full_name, 'admin', true
    FROM target_user
    CROSS JOIN admin_slot
    WHERE admin_slot.available
    ON CONFLICT (id) DO UPDATE
      SET role = 'admin', active = true
      WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE role = 'admin')
    RETURNING id
  `;

  if (created.length === 0) {
    console.error("No admin was created. Confirm the user exists and no admin profile is already set up.");
    process.exit(1);
  }

  console.log("Initial admin profile created.");
} catch {
  console.error("Could not create the admin profile. Confirm migrations are applied to the Neon dev branch.");
  process.exit(1);
}
