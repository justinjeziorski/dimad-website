"use client";

import { goFinances } from "@/lib/finances/nav";
import { goRevenue } from "@/lib/revenue/nav";

const TABS = [
  { href: "/dashboard/finances", label: "Command Center", id: "finances", kind: "finances" as const },
  { href: "/dashboard/revenue/expenses", label: "Expenses", id: "expenses", kind: "revenue" as const }
] as const;

export default function RevenueNav({
  active
}: {
  active: "overview" | "manual" | "expenses" | "finances";
}) {
  return (
    <nav style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
      {TABS.map((tab) => {
        const on = tab.id === active;
        return (
          <a
            key={tab.id}
            href="/dashboard#ent-crm"
            onClick={(event) => {
              event.preventDefault();
              if (tab.kind === "finances") goFinances(tab.href);
              else goRevenue(tab.href);
            }}
            style={{
              textDecoration: "none",
              border: "none",
              background: on ? "rgba(245,158,11,0.15)" : "transparent",
              color: on ? "#fcd34d" : "#94a3b8",
              borderRadius: 999,
              padding: "6px 12px",
              fontSize: 10,
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: on
                ? "inset 0 0 0 1px rgba(245,158,11,0.35)"
                : "inset 0 0 0 1px transparent"
            }}
          >
            {tab.label}
          </a>
        );
      })}
    </nav>
  );
}
