"use client";

import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function ChangePassword() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setMessage("");
    setError("");
    setBusy(true);
    const form = new FormData(formElement);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    if (newPassword.length < 12) {
      setError("Use at least 12 characters for the new password.");
      setBusy(false);
      return;
    }
    try {
      const { error: authError } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (authError) {
        const code = "code" in authError ? String(authError.code) : "";
        const message = "message" in authError ? String(authError.message) : "";
        setError(safeAuthError(message, code));
        return;
      }
      formElement.reset();
      setMessage("Password changed. Other sessions were signed out.");
    } catch (cause) {
      const code = typeof cause === "object" && cause !== null && "code" in cause ? String(cause.code) : "";
      const message = cause instanceof Error ? cause.message : "";
      setError(safeAuthError(message, code));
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

function safeAuthError(message: string, code: string) {
  const detail = message.replace(/[\r\n\t]/g, " ").trim();
  if (/invalid.*password|password.*invalid|incorrect.*password|wrong.*password/i.test(detail)) {
    return "The current password doesn’t match. Use the password that signs this account in.";
  }
  if (/password/i.test(detail) && /length|long|short|weak|policy/i.test(detail)) {
    return "Neon Auth rejected the new password. Try a different password with at least 12 characters.";
  }
  if (/network|fetch|timeout|connection/i.test(detail)) {
    return "Could not reach Neon Auth. Check the connection and try again.";
  }
  const visibleCode = code.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  if (detail && detail.length <= 180 && !/https?:\/\//i.test(detail)) return detail;
  return visibleCode ? `Neon Auth rejected the change (${visibleCode}).` : "Neon Auth could not change the password. Try again.";
}
