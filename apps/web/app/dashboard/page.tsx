import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getProfileByUserId } from "@/lib/db";
import SignOutButton from "../sign-out-button";
import ChangePassword from "./change-password";

export default async function DashboardPage() {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) redirect("/auth/sign-in");

  const profile = await getProfileByUserId(user.id);
  if (!profile || !profile.active) {
    return (
      <main className="page">
        <section className="card">
          <h1>No access</h1>
          <p>Your account has not been invited or has been deactivated.</p>
          <dl className="identity">
            <dt>Email</dt><dd>{user.email}</dd>
            <dt>User ID</dt><dd>{user.id}</dd>
          </dl>
          <SignOutButton />
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <section className="card">
        <h1>Your account</h1>
        <dl className="identity">
          <dt>Name</dt><dd>{profile.fullName}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>User ID</dt><dd>{user.id}</dd>
        </dl>
        <SignOutButton />
        <ChangePassword />
        {profile.role === "admin" && <div className="actions">
          <a className="button" href="/dashboard/add-staff">Add staff</a>
          <a className="button secondary" href="/dashboard/staff">Manage staff</a>
        </div>}
      </section>
    </main>
  );
}
