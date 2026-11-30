"use client";

import type { CSSProperties } from "react";
import type { ExecutiveBriefing } from "@/lib/finances/types";
import { SNAPSHOT_THEME } from "@/lib/snapshots/theme";

type Props = {
  briefing: ExecutiveBriefing;
  syncing?: boolean;
};

export default function AIFinancialInsights({ briefing, syncing }: Props) {
  return (
    <section style={wrap} aria-label="AI financial insights">
      <div style={head}>
        <div>
          <div style={eyebrow}>AI Financial Intelligence</div>
          <h2 style={title}>{briefing.title}</h2>
        </div>
        <div style={meta}>
          {syncing ? "Refreshing ledger…" : "Live from ledger"}
        </div>
      </div>
      <ol style={list}>
        {briefing.bullets.map((bullet, i) => (
          <li key={i} style={item}>
            <span style={index}>{i + 1}</span>
            <p style={text}>{bullet}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const wrap: CSSProperties = {
  padding: "16px 18px",
  borderRadius: 16,
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
  background: "linear-gradient(180deg, rgba(255,255,255,0.035) 0%, transparent 100%)"
};

const head: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  alignItems: "flex-start",
  marginBottom: 14
};

const eyebrow: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.16em",
  textTransform: "uppercase",
  color: "rgba(245,158,11,0.9)"
};

const title: CSSProperties = {
  margin: "6px 0 0",
  fontSize: 15,
  fontWeight: 600,
  letterSpacing: "-0.01em",
  color: "#f8fafc"
};

const meta: CSSProperties = {
  fontSize: 10,
  color: "#64748b",
  whiteSpace: "nowrap"
};

const list: CSSProperties = {
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexDirection: "column",
  gap: 10
};

const item: CSSProperties = {
  display: "flex",
  gap: 12,
  alignItems: "flex-start"
};

const index: CSSProperties = {
  flex: "0 0 auto",
  width: 22,
  height: 22,
  borderRadius: 999,
  display: "grid",
  placeItems: "center",
  fontSize: 10,
  fontWeight: 700,
  color: "#fcd34d",
  background: "rgba(245,158,11,0.15)",
  boxShadow: "inset 0 0 0 1px rgba(245,158,11,0.35)"
};

const text: CSSProperties = {
  margin: 0,
  fontSize: 12,
  lineHeight: 1.5,
  color: "#e2e8f0"
};
