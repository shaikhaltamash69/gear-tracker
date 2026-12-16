import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth/server";
import SignOutButton from "./sign-out-button";

async function AccountStatus() {
  const { data: session } = await auth.getSession();

  if (session?.user) {
    return (
      <section className="card" aria-live="polite">
        <h1>Signed in</h1>
        <p>Current user: {session.user.name} ({session.user.email})</p>
        <div className="actions">
          <Link className="button" href="/dashboard">Open account</Link>
          <SignOutButton />
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <h1>Gear Tracker</h1>
      <p>Sign in or create an account to continue.</p>
      <div className="actions">
        <Link className="button" href="/auth/sign-up">Create account</Link>
        <Link className="button secondary" href="/auth/sign-in">Sign in</Link>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <main className="page">
      <Suspense fallback={<p>Loading account…</p>}>
        <AccountStatus />
      </Suspense>
    </main>
  );
}
