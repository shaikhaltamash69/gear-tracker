import Link from "next/link";

export default function HomePage() {
  return (
    <main className="page">
      <section className="card">
        <h1>Gear Tracker</h1>
        <p>Sign in to continue.</p>
        <div className="actions">
          <Link className="button" href="/auth/sign-in">Sign in</Link>
        </div>
      </section>
    </main>
  );
}
