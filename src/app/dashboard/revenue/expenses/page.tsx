"use client";

import { useMemo, useState, type CSSProperties } from "react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import RevenueNav from "@/components/revenue/RevenueNav";
import {
  ExpenseRowsSkeleton,
  RevenueSkeletonStyles,
  SyncPill
} from "@/components/revenue/RevenueSkeletons";
import { useRevenueData } from "@/hooks/useRevenueData";
import { detectRecurringExpenses, money } from "@/lib/revenue/ledgerEngine";
import { goRevenue } from "@/lib/revenue/nav";
import type { UnifiedTransaction } from "@/lib/revenue/types";

export default function RevenueExpensesPage({ embedded = false }: { embedded?: boolean }) {
  const { ledger, setLedger, usingMock, loading, syncing, plaid, refresh } = useRevenueData();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "recurring">("all");

  const rows = useMemo(
    () =>
      ledger.filter(
        (r) => r.type === "EXPENSE" && (r.source === "plaid" || r.source === "manual")
      ),
    [ledger]
  );
  const showSkeletons = loading && !rows.length;
  const connected = Boolean(plaid?.connected) || (rows.some((r) => r.source === "plaid") && !usingMock);
  const institution = plaid?.institutionName || "";

  const recurring = useMemo(() => detectRecurringExpenses(rows), [rows]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (!q) return true;
      return (
        (r.merchantOrCustomer || "").toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.platformLabel.toLowerCase().includes(q)
      );
    });
  }, [rows, query]);

  const total = filtered.reduce((a, r) => a + r.amount, 0);

  function togglePersonal(id: string) {
    setLedger((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const personal = !(row.excluded || row.businessPersonal === "personal");
        return {
          ...row,
          excluded: personal,
          businessPersonal: personal ? "personal" : "business"
        } satisfies UnifiedTransaction;
      })
    );
  }

  const inner = (
    <>
      <RevenueSkeletonStyles />
      <RevenueNav active="expenses" />

      {usingMock ? (
        <p style={{ margin: "0 0 12px", color: "#64748b", fontSize: 11 }}>
          Demo Plaid expenses shown — connect Plaid in Settings → Integrations for live bank data.
        </p>
      ) : null}

      <section style={{ ...panelStyle, marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <p style={labelStyle}>Plaid connection</p>
            {showSkeletons ? (
              <div
                style={{
                  height: 22,
                  width: 160,
                  borderRadius: 8,
                  background: "rgba(255,255,255,0.06)"
                }}
              />
            ) : (
              <div style={{ fontSize: 18, fontWeight: 700 }}>
                {connected ? institution || "Connected bank" : "Not connected"}
              </div>
            )}
            <p style={{ margin: "4px 0 0", fontSize: 11, color: "#64748b" }}>
              {connected ? "Live expenses from linked accounts" : "Connect Plaid to replace demo spend"}
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={labelStyle}>Spend in view</p>
            {showSkeletons ? (
              <div
                style={{
                  height: 26,
                  width: 96,
                  marginLeft: "auto",
                  borderRadius: 8,
                  background: "rgba(255,255,255,0.06)"
                }}
              />
            ) : (
              <div style={{ fontSize: 22, fontWeight: 700 }}>{money(total)}</div>
            )}
          </div>
        </div>
      </section>

      <section style={panelStyle}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12, alignItems: "center" }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter merchant or category…"
            style={inputStyle}
          />
          <button type="button" style={pill(tab === "all")} onClick={() => setTab("all")}>
            All expenses
          </button>
          <button type="button" style={pill(tab === "recurring")} onClick={() => setTab("recurring")}>
            Recurring
          </button>
        </div>

        {tab === "recurring" ? (
          <div style={{ display: "grid", gap: 8 }}>
            {showSkeletons ? (
              <ExpenseRowsSkeleton count={4} />
            ) : recurring.length ? (
              recurring.map((r) => (
                <div key={r.merchant} style={rowCard}>
                  <div>
                    <strong style={{ fontSize: 13 }}>{r.merchant}</strong>
                    <p style={{ margin: "3px 0 0", fontSize: 11, color: "#64748b" }}>
                      {r.interval} · confidence {(r.confidence * 100).toFixed(0)}%
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700 }}>{money(r.monthlyAmount)}/mo</div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>{money(r.annualizedAmount)}/yr</div>
                  </div>
                </div>
              ))
            ) : (
              <p style={{ color: "#64748b", fontSize: 12 }}>No recurring merchants detected.</p>
            )}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {showSkeletons ? (
              <ExpenseRowsSkeleton />
            ) : filtered.length ? (
              filtered.map((row) => {
                const personal = row.excluded || row.businessPersonal === "personal";
                return (
                  <div key={row.id} style={rowCard}>
                    <div>
                      <strong style={{ fontSize: 13 }}>{row.merchantOrCustomer || row.platformLabel}</strong>
                      <p style={{ margin: "3px 0 0", fontSize: 11, color: "#64748b" }}>
                        {row.date.slice(0, 10)} · {row.category} · {row.platformLabel}
                      </p>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <strong>{money(row.amount)}</strong>
                      <button type="button" style={pill(!personal)} onClick={() => togglePersonal(row.id)}>
                        {personal ? "Excluded / Personal" : "Business"}
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <p style={{ color: "#64748b", fontSize: 12 }}>No Plaid expenses in view.</p>
            )}
          </div>
        )}
      </section>
    </>
  );

  if (embedded) {
    return (
      <div style={{ padding: "16px 16px 28px", maxWidth: 1120, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 12 }}>
          <SyncPill syncing={syncing} />
          <button type="button" style={btnStyle} onClick={() => void refresh({ forceSync: true })}>
            Refresh
          </button>
        </div>
        {inner}
      </div>
    );
  }

  return (
    <DashboardShell
      kicker="Finance"
      title="Expenses"
      subtitle="Plaid-synced bank expenses and detected recurring subscriptions. Mark rows Business or Excluded/Personal."
      actions={
        <>
          <SyncPill syncing={syncing} />
          <button type="button" style={btnStyle} onClick={() => goRevenue("/dashboard/revenue")}>
            ← Back to Revenue
          </button>
          <button type="button" style={btnStyle} onClick={() => void refresh({ forceSync: true })}>
            Refresh
          </button>
        </>
      }
    >
      {inner}
    </DashboardShell>
  );
}

const panelStyle: CSSProperties = {
  borderRadius: 16,
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
  background: "linear-gradient(180deg, rgba(255,255,255,0.035) 0%, transparent 100%)",
  padding: 16
};

const labelStyle: CSSProperties = {
  margin: "0 0 8px",
  fontSize: 10,
  letterSpacing: "0.16em",
  textTransform: "uppercase",
  color: "#94a3b8",
  fontWeight: 700
};

const rowCard: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  alignItems: "center",
  borderRadius: 12,
  padding: "10px 12px",
  background: "rgba(255,255,255,0.02)",
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
  color: "#e2e8f0"
};

const inputStyle: CSSProperties = {
  flex: 1,
  minWidth: 220,
  background: "rgba(255,255,255,0.03)",
  border: "none",
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
  borderRadius: 12,
  padding: "8px 10px",
  color: "#f1f5f9",
  font: "inherit",
  fontSize: 12
};

const btnStyle: CSSProperties = {
  border: "none",
  background: "transparent",
  color: "#94a3b8",
  borderRadius: 999,
  padding: "7px 12px",
  fontSize: 10,
  fontWeight: 600,
  cursor: "pointer",
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)"
};

function pill(active: boolean): CSSProperties {
  return {
    border: "none",
    background: active ? "rgba(245,158,11,0.15)" : "transparent",
    color: active ? "#fcd34d" : "#94a3b8",
    borderRadius: 999,
    padding: "6px 11px",
    fontSize: 10,
    fontWeight: 600,
    cursor: "pointer",
    boxShadow: active
      ? "inset 0 0 0 1px rgba(245,158,11,0.35)"
      : "inset 0 0 0 1px rgba(255,255,255,0.06)"
  };
}
