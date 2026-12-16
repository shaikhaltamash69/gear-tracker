import "server-only";

import { auth } from "@/lib/auth/server";
import { getNeonAuthRoleByUserId, getProfileByUserId } from "@/lib/db";
import { authorizeApiRequest } from "./access-policy.mjs";

type AppRole = "admin" | "staff";

export async function requireApiAccess(
  allowedRoles?: readonly AppRole[],
  options: { requireNeonAdmin?: boolean } = {},
) {
  const { data: session } = await auth.getSession();
  const result = await authorizeApiRequest({
    getSessionUser: async () => session?.user ? { id: session.user.id } : null,
    findProfile: getProfileByUserId,
    allowedRoles,
  });

  if (!result.ok) {
    const message = result.status === 401 ? "Unauthorized" : "Forbidden";
    return {
      ok: false as const,
      response: Response.json({ error: message }, { status: result.status }),
    };
  }

  const neonRole = options.requireNeonAdmin && session?.user
    ? await getNeonAuthRoleByUserId(session.user.id)
    : null;
  return { ...result, neonRole };
}
