import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import SignOutButton from "../sign-out-button";

export default async function DashboardPage() {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) redirect("/auth/sign-in");

  return (
    <main className="page">
      <section className="card">
        <h1>Your account</h1>
        <dl className="identity">
          <dt>Name</dt><dd>{user.name}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>User ID</dt><dd>{user.id}</dd>
        </dl>
        <SignOutButton />
      </section>
    </main>
  );
}
