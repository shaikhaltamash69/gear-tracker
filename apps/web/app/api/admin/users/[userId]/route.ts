import { getSqlClient } from "@/lib/db";
import { requireApiAccess } from "@/lib/auth/require-api-access";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const access = await requireApiAccess(["admin"]);
  if (!access.ok) return access.response;

  const { userId } = await params;
  if (!UUID_PATTERN.test(userId)) {
    return Response.json({ error: "User not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send a valid JSON body." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || typeof (body as { active?: unknown }).active !== "boolean") {
    return Response.json({ error: "Set active to true or false." }, { status: 400 });
  }

  const active = (body as { active: boolean }).active;
  const rows = await getSqlClient()`
    UPDATE profiles
    SET active = ${active}
    WHERE id = ${userId} AND role = 'staff'
    RETURNING id, full_name AS "fullName", role, active
  `;

  if (rows.length === 0) {
    return Response.json({ error: "Staff profile not found." }, { status: 404 });
  }

  return Response.json({ profile: rows[0] });
}
