import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { assertDevDatabase } from "./assert-dev-database.mjs";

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
  await migrate(drizzle(sql), { migrationsFolder: "./db/migrations" });
  console.log("Neon dev migrations applied.");
} catch (error) {
  const name = error instanceof Error ? error.name : typeof error;
  const cause = error instanceof Error ? error.cause : undefined;
  const code = typeof cause === "object" && cause !== null && "code" in cause
    ? String(cause.code)
    : typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "unknown";
  const rawMessage = cause instanceof Error
    ? cause.message
    : error instanceof Error
      ? error.message
      : "Unknown migration error.";
  const safeMessage = rawMessage
    .split(databaseUrl)
    .join("<DATABASE_URL>")
    .replace(/(postgres(?:ql)?:\/\/)[^@/\s]+@/gi, "$1<redacted>@")
    .slice(0, 240);
  console.error(`Migration failed (${name}, database code: ${code}): ${safeMessage}`);
  process.exit(1);
}
