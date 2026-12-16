import { requireApiAccess } from "@/lib/auth/require-api-access";

export async function GET() {
  const access = await requireApiAccess();
  if (!access.ok) return access.response;

  return Response.json({
    user: { id: access.user.id },
    profile: access.profile,
  });
}
