"use client";

import { useEffect } from "react";

/**
 * Standalone /admin/dim redirects into the dashboard Settings → Admin tab.
 * Staff tooling now lives in the logged-in vault (no token paste).
 */
export default function AdminDimPage() {
  useEffect(() => {
    const target = "/dashboard/index.html#settings-admin";
    window.location.replace(target);
  }, []);

  return (
    <main style={{ maxWidth: 480, margin: "80px auto", padding: 24, fontFamily: "ui-sans-serif, system-ui", color: "#e2e8f0" }}>
      <h1 style={{ fontSize: 22, fontWeight: 700 }}>Opening dashboard Admin…</h1>
      <p style={{ color: "#94a3b8", marginTop: 8, fontSize: 14 }}>
        Admin tools are in Settings → Admin while signed in as staff (
        <code>admin@dimad.co</code>).
      </p>
      <a href="/dashboard/index.html#settings-admin" style={{ color: "#fbbf24", display: "inline-block", marginTop: 16 }}>
        Continue to dashboard
      </a>
      <a href="/admin/users" style={{ color: "#fbbf24", display: "inline-block", marginTop: 16, marginLeft: 16 }}>
        Membership & users
      </a>
    </main>
  );
}
