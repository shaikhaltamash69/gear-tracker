"use client";

import { FormEvent, useState } from "react";

type Created = { profile: { fullName: string; email?: string; role: "admin" | "staff" }; temporaryPassword: string };

export default function AddStaffForm() {
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setCreated(null);
    setBusy(true);
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          email: String(form.get("email") ?? ""),
          role: String(form.get("role") ?? "staff"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not create this account.");
      formElement.reset();
      setCreated(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this account. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    {!created && <form className="form" onSubmit={submit}>
      <label htmlFor="staff-name">Name</label><input id="staff-name" name="name" autoComplete="name" maxLength={160} required />
      <label htmlFor="staff-email">Email address</label><input id="staff-email" name="email" type="email" autoComplete="email" required />
      <label htmlFor="staff-role">Gear Tracker access</label>
      <select id="staff-role" name="role" defaultValue="staff"><option value="staff">Staff</option><option value="admin">Admin</option></select>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" type="submit" disabled={busy}>{busy ? "Creating login…" : "Create login"}</button>
    </form>}
    {created && <section aria-live="polite">
      <h2>Login created for {created.profile.fullName}</h2>
      <p>This temporary password is shown once. Copy it and give it to the staff member securely. They should change it after signing in.</p>
      <label htmlFor="temporary-password">Temporary password</label>
      <input id="temporary-password" readOnly value={created.temporaryPassword} onFocus={(event) => event.currentTarget.select()} />
      <p>Gear Tracker access: <strong>{created.profile.role}</strong>. Neon Auth access remains a normal user.</p>
      <button className="button secondary" type="button" onClick={() => setCreated(null)}>Done</button>
    </section>}
  </>;
}
