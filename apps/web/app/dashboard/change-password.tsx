"use client";

import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function ChangePassword() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    if (newPassword.length < 12) {
      setError("Use at least 12 characters for the new password.");
      setBusy(false);
      return;
    }
    try {
      await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      event.currentTarget.reset();
      setMessage("Password changed. Other sessions were signed out.");
    } catch {
      setError("Password could not be changed. Check your current password and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <details className="password-box">
    <summary>Change password</summary>
    <form className="form" onSubmit={submit}>
      <label htmlFor="current-password">Current password</label>
      <input id="current-password" name="currentPassword" type="password" autoComplete="current-password" required />
      <label htmlFor="new-password">New password</label>
      <input id="new-password" name="newPassword" type="password" autoComplete="new-password" minLength={12} required />
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button className="button secondary" type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
    </form>
  </details>;
}
