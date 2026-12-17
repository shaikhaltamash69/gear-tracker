"use client";

import { useEffect, useState } from "react";

type StaffProfile = { id: string; fullName: string; email: string; active: boolean };

export default function StaffList() {
  const [users, setUsers] = useState<StaffProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadUsers() {
    setError("");
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not load staff.");
      setUsers(result.users);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load staff. Try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadUsers(); }, []);

  async function setActive(user: StaffProfile) {
    const active = !user.active;
    if (!active && !window.confirm(`Deactivate ${user.fullName}? They will lose access to Gear Tracker.`)) return;
    setBusyId(user.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update this staff account.");
      setUsers((current) => current.map((item) => item.id === user.id ? { ...item, active } : item));
      setMessage(active ? `${user.fullName} can sign in again.` : `${user.fullName} has been deactivated.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this staff account. Try again.");
    } finally {
      setBusyId("");
    }
  }

  if (loading) return <p role="status">Loading staff…</p>;
  if (error && users.length === 0) return <div><p className="error" role="alert">{error}</p><button className="button secondary" onClick={() => { setLoading(true); void loadUsers(); }}>Try again</button></div>;
  if (users.length === 0) return <p>No staff accounts yet.</p>;

  return <div className="staff-list">
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {users.map((user) => <article className="staff-row" key={user.id}>
      <div><strong>{user.fullName}</strong><div>{user.email}</div><small>{user.active ? "Active" : "Deactivated"}</small></div>
      <button className={user.active ? "button danger" : "button secondary"} onClick={() => void setActive(user)} disabled={busyId === user.id}>
        {busyId === user.id ? "Saving…" : user.active ? "Deactivate" : "Reactivate"}
      </button>
    </article>)}
  </div>;
}
