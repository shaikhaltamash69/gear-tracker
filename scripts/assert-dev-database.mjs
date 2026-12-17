export function assertDevDatabase({ branch, databaseUrl, expectedHost }) {
  if (branch !== "dev") {
    throw new Error("Set NEON_BRANCH=dev; database commands are blocked for all other branches.");
  }
  if (!databaseUrl) throw new Error("DATABASE_URL is required.");
  if (!expectedHost) throw new Error("DEV_DB_HOST is required; set it to the exact Neon dev database hostname.");

  let actualHost;
  try {
    const parsedUrl = new URL(databaseUrl);
    if (parsedUrl.protocol !== "postgres:" && parsedUrl.protocol !== "postgresql:") {
      throw new Error("Unsupported database URL protocol");
    }
    actualHost = parsedUrl.hostname.toLowerCase();
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL URL.");
  }
  if (actualHost !== expectedHost.trim().toLowerCase()) {
    throw new Error("DATABASE_URL host does not match DEV_DB_HOST; refusing database operation.");
  }
}
