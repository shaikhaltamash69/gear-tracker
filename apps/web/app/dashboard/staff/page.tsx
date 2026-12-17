import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getProfileByUserId } from "@/lib/db";
import StaffList from "./staff-list";

export default async function ManageStaffPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const profile = await getProfileByUserId(session.user.id);
  if (!profile?.active || profile.role !== "admin") {
    return <main className="page"><section className="card"><h1>Not allowed</h1><p>You need an active admin account to manage staff.</p><a className="button secondary" href="/dashboard">Back to dashboard</a></section></main>;
  }

  return <main className="page"><section className="card staff-card">
    <a href="/dashboard">← Dashboard</a>
    <h1>Manage staff</h1>
    <p>Deactivate a staff login to block access. You can reactivate it later.</p>
    <StaffList />
  </section></main>;
}
