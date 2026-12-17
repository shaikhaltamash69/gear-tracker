import "server-only";

import { neon, Pool } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { drizzle as drizzleWebSocket } from "drizzle-orm/neon-serverless";
import * as schema from "../../../db/schema";
import { profiles } from "../../../db/schema";

function connectionString() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for server-side database access.");
  return url;
}

export function getSqlClient() {
  return neon(connectionString());
}

export function getDb() {
  return drizzle(getSqlClient(), { schema });
}

let transactionalPool: Pool | undefined;

/** Use only when a request needs a real multi-step database transaction. */
export function getTransactionalDb() {
  transactionalPool ??= new Pool({ connectionString: connectionString() });
  return drizzleWebSocket({ client: transactionalPool, schema });
}

export async function getProfileByUserId(userId: string) {
  const [profile] = await getDb()
    .select({ fullName: profiles.fullName, role: profiles.role, active: profiles.active })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);
  return profile ?? null;
}

export async function getNeonAuthRoleByUserId(userId: string) {
  const [user] = await getSqlClient()`
    SELECT role FROM neon_auth."user" WHERE id = ${userId} LIMIT 1
  `;
  return typeof user?.role === "string" ? user.role : null;
}
