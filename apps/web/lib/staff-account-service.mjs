export async function createStaffAccount({
  neonAdminRole,
  name,
  email,
  appRole,
  temporaryPassword,
  createLogin,
  removeLogin,
  createProfile,
}) {
  if (neonAdminRole !== "admin") {
    return { status: 403, body: { error: "Your Neon Auth account must also have the Neon admin role." } };
  }

  let createdUser;
  let result;
  try {
    result = await createLogin({
      email,
      name,
      password: temporaryPassword,
      role: "user",
    });
  } catch {
    return { status: 502, body: { error: "Neon Auth could not create the login. Try again." } };
  }
  if (result?.error) {
    const status = result.error.status ?? result.error.statusCode;
    if (status === 409 || status === 422 || /already exists|duplicate/i.test(result.error.message ?? "")) {
      return { status: 409, body: { error: "An account with this email already exists." } };
    }
    if (status === 401 || status === 403) {
      return { status: 403, body: { error: "Neon Auth did not authorize this account to create users. Confirm your Neon admin role." } };
    }
    return { status: 502, body: { error: "Neon Auth could not create the login. Try again." } };
  }

  try {
    createdUser = result?.data?.user ?? result?.user ?? result?.data;
    if (!createdUser?.id) throw new Error("Created user id missing");
    const profile = await createProfile({ id: createdUser.id, name, email, role: appRole });
    return { status: 201, body: { profile, temporaryPassword } };
  } catch {
    if (createdUser?.id) {
      try {
        const removal = await removeLogin(createdUser.id);
        if (removal?.error) throw new Error("Neon Auth rejected user removal");
      } catch {
        return { status: 500, body: { error: "The staff profile could not be saved and Neon Auth did not confirm login removal. Ask the owner to remove this login in Neon Console before retrying." } };
      }
    }
    return { status: 500, body: { error: "The staff profile could not be saved. The new login was removed; check Neon Auth if it still appears." } };
  }
}
