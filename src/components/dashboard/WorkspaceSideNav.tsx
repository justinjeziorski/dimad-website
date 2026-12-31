"use client";

import { useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";

type Item = { id: string; label: string; badge?: string };

const GLOBAL: Item[] = [
  { id: "ent-dashboard", label: "Dashboard" },
  { id: "ent-email", label: "Inbox" },
  { id: "dimad-calendar", label: "dimad Calendar" },
  { id: "dimad-dimdrive", label: "dimDrive" },
  { id: "dimad-notepad", label: "dimPad" },
  { id: "dimad-ai-hub", label: "dimad AI" }
];

const GROUPS: { id: string; label: string; items: Item[] }[] = [
  {
    id: "entrepreneur",
    label: "Entrepreneur",
    items: [
      { id: "ent-crm", label: "Revenue" },
      { id: "ent-growth", label: "Growth" },
      { id: "ent-invoices", label: "Billing" },
      { id: "ent-stocks", label: "Financial Markets" },
      { id: "ent-goals", label: "Accountability" },
      { id: "ent-tasks", label: "Task Manager" }
    ]
  },
  {
    id: "creator",
    label: "Creator",
    items: [
      { id: "creator-writespace", label: "WriteSpace" },
      { id: "creator-design", label: "Design Suite", badge: "Demo" },
      { id: "creator-pipeline", label: "Creator Pipeline" },
      { id: "creator-projects", label: "Active Projects" },
      { id: "creator-scheduler", label: "Content Calendar" },
      { id: "creator-vault", label: "Asset & Media Vault" }
    ]
  },
  {
    id: "nomad",
    label: "Nomad",
    items: [
      { id: "nomad-city", label: "Your City" },
      { id: "nomad-concierge", label: "dimad Concierge" },
      { id: "nomad-maps", label: "Digital Maps" },
      { id: "nomad-guides", label: "Travel Guides" },
      { id: "nomad-language", label: "Language Survival Kit" },
      { id: "nomad-toolbox", label: "Travel Toolbox" }
    ]
  },
];

function shellHref(id: string) {
  return `/dashboard#${id}`;
}

function brandLabel(label: string) {
  const parts = label.split(/(dimad)/i);
  return parts.map((part, index) =>
    part.toLowerCase() === "dimad" ? (
      <span key={index} className="dimad-brand">
        dimad
      </span>
    ) : (
      <span key={index}>{part}</span>
    )
  );
}

function isCurrent(id: string, pathname: string) {
  if (id === "ent-crm") {
    return pathname.startsWith("/dashboard/revenue") || pathname.startsWith("/dashboard/finances");
  }
  if (id === "ent-growth") return pathname.startsWith("/dashboard/growth");
  return false;
}

export default function WorkspaceSideNav() {
  const pathname = usePathname() || "";
  const [open, setOpen] = useState<Record<string, boolean>>({ entrepreneur: true });

  return (
    <nav className="dimad-workspace-nav" aria-label="Dashboard" style={navStyle}>
      <div style={headerStyle}>Navigation</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {GLOBAL.map((item) => (
          <a key={item.id} href={shellHref(item.id)} style={linkStyle(false)}>
            {brandLabel(item.label)}
          </a>
        ))}
      </div>
      {GROUPS.map((group) => {
        const expanded = Boolean(open[group.id]);
        return (
          <div key={group.id} style={{ marginTop: 12 }}>
            <button
              type="button"
              onClick={() => setOpen((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
              style={groupBtn}
              aria-expanded={expanded}
            >
              <span>{group.label}</span>
              <span aria-hidden style={{ fontSize: 9, opacity: 0.7 }}>
                {expanded ? "▾" : "▸"}
              </span>
            </button>
            {expanded ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 4, paddingLeft: 8 }}>
                {group.items.map((item) => (
                  <a key={item.id} href={shellHref(item.id)} style={linkStyle(isCurrent(item.id, pathname))}>
                    <span>{brandLabel(item.label)}</span>
                    {item.badge ? <span style={demoBadge}>{item.badge}</span> : null}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      <a href={shellHref("settings")} style={{ ...linkStyle(false), marginTop: 14 }}>
        Settings & Vault
      </a>
    </nav>
  );
}

const navStyle: CSSProperties = {
  width: 185,
  flex: "0 0 185px",
  position: "sticky",
  top: 0,
  height: "100vh",
  overflowY: "auto",
  boxSizing: "border-box",
  padding: "12px 8px 16px",
  background: "var(--bg-nav, #0c1018)",
  borderRight: "1px solid var(--border-hairline, rgba(255,255,255,0.08))",
  color: "var(--text-primary, #e2e8f0)"
};

const headerStyle: CSSProperties = {
  fontSize: 8,
  fontWeight: 700,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: "var(--text-muted, #64748b)",
  padding: "4px 8px 10px",
  borderBottom: "1px solid var(--border-hairline, rgba(255,255,255,0.08))",
  marginBottom: 10
};

const groupBtn: CSSProperties = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  border: "1px solid var(--border-hairline, rgba(255,255,255,0.08))",
  background: "transparent",
  color: "var(--accent-gold, #f5b942)",
  borderRadius: 8,
  padding: "8px 10px",
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  cursor: "pointer",
  fontFamily: "inherit"
};

function linkStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 6,
    textDecoration: "none",
    borderRadius: 8,
    padding: "6px 8px",
    fontSize: 10,
    fontWeight: active ? 700 : 500,
    color: active ? "var(--accent-gold, #fcd34d)" : "var(--text-secondary, #94a3b8)",
    background: active ? "rgba(245,158,11,0.12)" : "transparent"
  };
}

const demoBadge: CSSProperties = {
  marginLeft: "auto",
  fontSize: 9,
  fontWeight: 600,
  lineHeight: 1,
  color: "#fcd34d",
  border: "1px solid rgba(245,158,11,0.35)",
  borderRadius: 999,
  padding: "2px 6px",
  flexShrink: 0
};
