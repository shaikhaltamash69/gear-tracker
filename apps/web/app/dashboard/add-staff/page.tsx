import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getNeonAuthRoleByUserId, getProfileByUserId } from "@/lib/db";
import AddStaffForm from "./staff-form";

export default async function AddStaffPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const profile = await getProfileByUserId(session.user.id);
  if (!profile?.active || profile.role !== "admin") {
    return <main className="page"><section className="card"><h1>Not allowed</h1><p>You need an active admin account to add staff.</p><a className="button secondary" href="/dashboard">Back to dashboard</a></section></main>;
  }
  const neonRole = await getNeonAuthRoleByUserId(session.user.id);
  if (neonRole !== "admin") {
    return <main className="page"><section className="card"><h1>Owner setup needed</h1><p>Your account has app admin access, but Neon Auth also requires its admin role for creating logins. Ask the owner to grant the Neon admin role to the owner account only in Neon Console → Auth → Users → Make admin.</p><a className="button secondary" href="/dashboard">Back to dashboard</a></section></main>;
  }
  return <main className="page"><section className="card"><a href="/dashboard">← Dashboard</a><h1>Add staff</h1><p>Create a login and choose what this person can do in Gear Tracker.</p><AddStaffForm /></section></main>;
}
