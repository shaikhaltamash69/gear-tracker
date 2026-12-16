import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

if (process.env.NEON_BRANCH !== "dev") {
  console.error("Set NEON_BRANCH=dev before running migrations; production branches are blocked.");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is missing. Set it to the Neon dev branch connection string.");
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
