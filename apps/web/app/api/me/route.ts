import { auth } from "@/lib/auth/server";

export async function GET() {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  return Response.json({
    user: { id: user.id, name: user.name, email: user.email },
  });
}
