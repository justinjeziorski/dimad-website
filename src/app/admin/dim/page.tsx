"use client";

import { useState } from "react";

/**
 * Minimal admin shell for DIM economy.
 * Requires Firebase custom claim admin:true (scripts/set-admin.ts).
 */
export default function AdminDimPage() {
  const [query, setQuery] = useState("");
  const [token, setToken] = useState("");
  const [result, setResult] = useState<unknown>(null);
  const [error, setError] = useState("");

  async function search() {
    setError("");
    try {
      const res = await fetch(`/api/admin/dim/users?query=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Request failed");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  async function runReconcile() {
    setError("");
    try {
      const res = await fetch("/api/admin/dim/reconciliation/run", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Request failed");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <main style={{ maxWidth: 880, margin: "40px auto", padding: 24, fontFamily: "ui-sans-serif, system-ui" }}>
      <h1 style={{ fontSize: 28, fontWeight: 700 }}>DIM Admin</h1>
      <p style={{ color: "#64748b", marginTop: 8 }}>
        Paste a Firebase ID token for an admin user. Search by email or uid.
      </p>
      <label style={{ display: "block", marginTop: 20, fontSize: 12, fontWeight: 600 }}>ID token</label>
      <textarea
        value={token}
        onChange={(e) => setToken(e.target.value)}
        rows={3}
        style={{ width: "100%", marginTop: 6, padding: 10, borderRadius: 8, border: "1px solid #cbd5e1" }}
      />
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="email or uid"
          style={{ flex: 1, padding: 10, borderRadius: 8, border: "1px solid #cbd5e1" }}
        />
        <button type="button" onClick={() => void search()} style={{ padding: "10px 16px", borderRadius: 8 }}>
          Search
        </button>
        <button type="button" onClick={() => void runReconcile()} style={{ padding: "10px 16px", borderRadius: 8 }}>
          Run reconcile
        </button>
      </div>
      {error ? <p style={{ color: "#dc2626", marginTop: 12 }}>{error}</p> : null}
      <pre
        style={{
          marginTop: 20,
          padding: 16,
          background: "#0f172a",
          color: "#e2e8f0",
          borderRadius: 12,
          overflow: "auto",
          fontSize: 12
        }}
      >
        {result ? JSON.stringify(result, null, 2) : "No results yet"}
      </pre>
    </main>
  );
}
