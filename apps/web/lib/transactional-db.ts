import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "../../../db/schema.ts";

function connectionString() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for server-side database access.");
  return url;
}

let transactionalPool: Pool | undefined;

/** Use only from Node.js server code that needs a real multi-step transaction. */
export function getTransactionalDb() {
  transactionalPool ??= new Pool({ connectionString: connectionString() });
  return drizzle({ client: transactionalPool, schema });
}

/** Close the pool for one-shot scripts and integration tests. */
export async function closeTransactionalDb() {
  if (!transactionalPool) return;
  const pool = transactionalPool;
  transactionalPool = undefined;
  await pool.end();
}
