/** @typedef {"admin" | "staff"} AppRole */
/** @typedef {{ id: string }} SessionUser */
/** @typedef {{ role: AppRole; active: boolean }} ProfileAccess */
/** @typedef {{ ok: true; user: SessionUser; profile: ProfileAccess } | { ok: false; status: 401 | 403 }} AuthorizationResult */

/**
 * @param {{
 *   getSessionUser: () => Promise<SessionUser | null>,
 *   findProfile: (userId: string) => Promise<ProfileAccess | null>,
 *   allowedRoles?: readonly AppRole[],
 * }} dependencies
 * @returns {Promise<AuthorizationResult>}
 */
export async function authorizeApiRequest({
  getSessionUser,
  findProfile,
  allowedRoles = ["admin", "staff"],
}) {
  const user = await getSessionUser();
  if (!user) return { ok: false, status: 401 };

  const profile = await findProfile(user.id);
  if (!profile || !profile.active || !allowedRoles.includes(profile.role)) {
    return { ok: false, status: 403 };
  }

  return { ok: true, user, profile };
}
