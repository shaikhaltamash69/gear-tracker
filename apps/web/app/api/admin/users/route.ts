import { randomBytes } from "node:crypto";
import { auth } from "@/lib/auth/server";
import { getSqlClient } from "@/lib/db";
import { requireApiAccess } from "@/lib/auth/require-api-access";
import { createStaffAccount } from "@/lib/staff-account-service.mjs";

export const runtime = "nodejs";

type NeonAdminApi = {
  createUser(input: { email: string; name: string; password: string; role: "user" }): Promise<{
    data?: { user?: { id: string } };
    error?: { status?: number; message?: string } | null;
  }>;
  removeUser(input: { userId: string }): Promise<{ error?: { message?: string } | null }>;
};

export async function GET() {
  const access = await requireApiAccess(["admin"]);
  if (!access.ok) return access.response;

  const users = await getSqlClient()`
    SELECT p.id, p.full_name AS "fullName", u.email, p.active
    FROM profiles p
    JOIN neon_auth."user" u ON u.id = p.id
    WHERE p.role = 'staff'
    ORDER BY p.full_name, u.email
  `;
  return Response.json({ users });
}

export async function POST(request: Request) {
  const access = await requireApiAccess(["admin"], { requireNeonAdmin: true });
  if (!access.ok) return access.response;
  if (access.neonRole !== "admin") {
    return Response.json(
      { error: "Your Neon Auth account must also have the Neon admin role to add staff." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send a valid JSON body." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Enter a name, email, and role." }, { status: 400 });
  }
  const fields = body as { name?: unknown; email?: unknown; role?: unknown };
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  const email = typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
  const role = fields.role;
  if (!name || name.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    return Response.json({ error: "Enter a name and valid email address." }, { status: 400 });
  }
  if (role !== "admin" && role !== "staff") {
    return Response.json({ error: "Choose staff or admin access." }, { status: 400 });
  }

  if (!request.headers.get("cookie")) {
    return Response.json({ error: "Your sign-in session is missing. Sign in again and retry." }, { status: 401 });
  }

  const neonAdmin = auth.admin as NeonAdminApi;
  const result = await createStaffAccount({
    neonAdminRole: access.neonRole,
    name,
    email,
    appRole: role,
    temporaryPassword: randomBytes(32).toString("base64url"),
    createLogin: async (user: { email: string; name: string; password: string; role: "user" }) =>
      neonAdmin.createUser(user),
    removeLogin: async (userId: string) => neonAdmin.removeUser({ userId }),
    createProfile: async ({ id, name: fullName, role: appRole }: { id: string; name: string; role: "admin" | "staff" }) => {
      const rows = await getSqlClient()`
        INSERT INTO profiles (id, full_name, role, active)
        VALUES (${id}, ${fullName}, ${appRole}, true)
        RETURNING id, full_name AS "fullName", role, active
      `;
      if (rows.length !== 1) throw new Error("Profile insert did not return a row");
      return rows[0];
    },
  });

  return Response.json(result.body, { status: result.status });
}
