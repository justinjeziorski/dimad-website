"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { PLANS, type PlanTier } from "@/config/plans";
import { useUser } from "@/components/auth/UserProvider";
import { TRIAL_WINDOW_MS } from "@/lib/users/access";

type MembershipUser = {
  uid: string;
  email: string;
  displayName: string;
  role: "user" | "admin" | null;
  planTier: PlanTier | null;
  subscriptionStatus: "trialing" | "active" | "past_due" | "canceled" | "expired" | null;
  trialEndsAt: number | null;
  currentPeriodEnd: number | null;
  usage?: { aiRequests: number; storageBytes: number; periodResetAt: number };
  onboardingComplete?: boolean;
  legacyUnmetered?: boolean;
  createdAt?: number;
};

const TIERS: Array<PlanTier | ""> = ["", "trial", "launch", "premium", "sovereign"];
const STATUSES = ["", "trialing", "active", "past_due", "canceled", "expired"] as const;

export default function AdminUsersPage() {
  const { loading, firebaseUser, isAdmin, getIdToken } = useUser();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<MembershipUser[]>([]);
  const [capped, setCapped] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<MembershipUser | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async (search: string) => {
    setBusy(true);
    setError("");
    try {
      const token = await getIdToken();
      if (!token) {
        setError("Sign in again to load members.");
        return;
      }
      const res = await fetch(`/api/admin/membership/users?query=${encodeURIComponent(search)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || "Could not load members.");
        return;
      }
      setUsers(data.users || []);
      setCapped(Boolean(data.capped));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load members.");
    } finally {
      setBusy(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    if (loading || !firebaseUser || !isAdmin) return;
    void load("");
  }, [loading, firebaseUser, isAdmin, load]);

  function select(user: MembershipUser) {
    setSelected(user.uid);
    setDraft({ ...user });
    setNotice("");
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch(`/api/admin/membership/users/${encodeURIComponent(draft.uid)}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          role: draft.role === "admin" ? "admin" : "user",
          ...(draft.planTier ? { planTier: draft.planTier } : {}),
          ...(draft.subscriptionStatus ? { subscriptionStatus: draft.subscriptionStatus } : {}),
          trialEndsAt: draft.trialEndsAt,
          currentPeriodEnd: draft.currentPeriodEnd
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || "Save failed.");
        return;
      }
      setNotice("Saved.");
      setUsers((current) => current.map((user) => (user.uid === data.user.uid ? { ...user, ...data.user } : user)));
      setDraft((current) => (current ? { ...current, ...data.user } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  function applyTrial() {
    if (!draft) return;
    const trialEndsAt = Date.now() + TRIAL_WINDOW_MS;
    setDraft({ ...draft, planTier: "trial", subscriptionStatus: "trialing", trialEndsAt });
  }

  if (loading) return <Shell><p style={muted}>Checking your session…</p></Shell>;
  if (!firebaseUser) {
    return (
      <Shell>
        <h1 style={title}>Members</h1>
        <p style={muted}>Sign in with a staff account, then come back to this page.</p>
        <a href="/login.html" style={primary}>Sign in</a>
      </Shell>
    );
  }
  if (!isAdmin) {
    return (
      <Shell>
        <h1 style={title}>Members</h1>
        <p style={muted}>This page is for dimad staff.</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p style={kicker}>Admin</p>
          <h1 style={title}>Members</h1>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void load(query);
          }}
          style={{ display: "flex", gap: 8, alignItems: "center" }}
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Email, name, or uid"
            style={input}
          />
          <button type="submit" disabled={busy} style={primary}>
            {busy ? "Working…" : "Search"}
          </button>
        </form>
      </div>
      {capped ? <p style={muted}>Showing the first 200 accounts. Search by email to find someone outside that set.</p> : null}
      {error ? <p style={errorStyle}>{error}</p> : null}
      {notice ? <p style={{ color: "#86efac" }}>{notice}</p> : null}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.2fr) minmax(280px, 0.8fr)", gap: 16, marginTop: 18 }}>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ color: "#94a3b8", textAlign: "left" }}>
                <th style={th}>Member</th>
                <th style={th}>Plan</th>
                <th style={th}>Status</th>
                <th style={th}>AI</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr
                  key={user.uid}
                  onClick={() => select(user)}
                  style={{ cursor: "pointer", background: selected === user.uid ? "rgba(245,185,66,0.08)" : "transparent" }}
                >
                  <td style={td}>
                    <div style={{ fontWeight: 650 }}>{user.displayName || user.email || user.uid}</div>
                    <div style={{ color: "#94a3b8" }}>{user.email}</div>
                  </td>
                  <td style={td}>{user.planTier || "Legacy"}</td>
                  <td style={td}>{user.subscriptionStatus || "—"}</td>
                  <td style={td}>{user.usage?.aiRequests ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!users.length && !busy ? <p style={muted}>No members matched.</p> : null}
        </div>
        <aside style={panel}>
          {draft ? (
            <>
              <h2 style={{ fontSize: 16, margin: "0 0 4px" }}>{draft.email || draft.uid}</h2>
              <p style={{ ...muted, marginTop: 0 }}>{draft.uid}</p>
              <label style={label}>Role</label>
              <select value={draft.role || "user"} onChange={(event) => setDraft({ ...draft, role: event.target.value as "user" | "admin" })} style={input}>
                <option value="user">user</option>
                <option value="admin">admin</option>
              </select>
              <label style={label}>Plan</label>
              <select
                value={draft.planTier || ""}
                onChange={(event) => setDraft({ ...draft, planTier: (event.target.value || null) as PlanTier | null })}
                style={input}
              >
                {TIERS.map((tier) => (
                  <option key={tier || "none"} value={tier}>
                    {tier ? `${PLANS[tier].name} · ${PLANS[tier].price}` : "Unset"}
                  </option>
                ))}
              </select>
              <label style={label}>Status</label>
              <select
                value={draft.subscriptionStatus || ""}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    subscriptionStatus: (event.target.value || null) as MembershipUser["subscriptionStatus"]
                  })
                }
                style={input}
              >
                {STATUSES.map((status) => (
                  <option key={status || "none"} value={status}>
                    {status || "Unset"}
                  </option>
                ))}
              </select>
              <label style={label}>Trial ends</label>
              <input
                type="datetime-local"
                value={toLocalInput(draft.trialEndsAt)}
                onChange={(event) => setDraft({ ...draft, trialEndsAt: fromLocalInput(event.target.value) })}
                style={input}
              />
              <label style={label}>Current period ends</label>
              <input
                type="datetime-local"
                value={toLocalInput(draft.currentPeriodEnd)}
                onChange={(event) => setDraft({ ...draft, currentPeriodEnd: fromLocalInput(event.target.value) })}
                style={input}
              />
              <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                <button type="button" onClick={applyTrial} style={secondary}>
                  Restart 7-day trial
                </button>
                <button type="button" onClick={() => void save()} disabled={busy} style={primary}>
                  Save
                </button>
              </div>
            </>
          ) : (
            <p style={muted}>Select a member to change plan, role, or trial end.</p>
          )}
        </aside>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main style={{ minHeight: "100vh", padding: "32px 20px 64px", background: "#0b0e14", color: "#f8fafc", fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>{children}</div>
    </main>
  );
}

function toLocalInput(value: number | null) {
  if (!value) return "";
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string) {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

const title = { fontSize: 28, margin: "4px 0 12px" };
const kicker = { margin: 0, color: "#fbbf24", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase" as const, fontWeight: 700 };
const muted = { color: "#94a3b8", fontSize: 14 };
const errorStyle = { color: "#fb7185" };
const input = {
  width: "100%",
  boxSizing: "border-box" as const,
  background: "rgba(255,255,255,0.03)",
  color: "#f8fafc",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 12,
  padding: "10px 12px"
};
const primary = {
  background: "#f59e0b",
  color: "#0f172a",
  fontWeight: 700,
  border: 0,
  borderRadius: 999,
  padding: "10px 16px",
  textDecoration: "none",
  cursor: "pointer"
};
const secondary = { ...primary, background: "transparent", color: "#e2e8f0", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.12)" };
const label = { display: "block", margin: "12px 0 6px", color: "#94a3b8", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase" as const };
const th = { padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)" };
const td = { padding: "10px", borderBottom: "1px solid rgba(255,255,255,0.06)", verticalAlign: "top" as const };
const panel = { background: "rgba(255,255,255,0.03)", borderRadius: 16, padding: 16, boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)" };
