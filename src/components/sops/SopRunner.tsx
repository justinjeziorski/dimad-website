"use client";

import type { CSSProperties } from "react";
import SopExportBar from "@/components/sops/SopExportBar";
import { openAllSectionLinks } from "@/lib/sops/export";
import {
  collectSectionUrls,
  countCompletedToday,
  countSopItems,
  timeSortKey,
  type SopTemplate
} from "@/lib/sops/types";

type Props = {
  sops: SopTemplate[];
  activeId: string | null;
  uid: string | null;
  onSelect: (id: string) => void;
  onToggle: (sopId: string, itemId: string, completed: boolean) => void;
  onEdit: (sop: SopTemplate) => void;
  onCreate: () => void;
  onDelete: (sop: SopTemplate) => void;
};

export default function SopRunner({
  sops,
  activeId,
  uid,
  onSelect,
  onToggle,
  onEdit,
  onCreate,
  onDelete
}: Props) {
  const active = sops.find((sop) => sop.id === activeId) || sops[0] || null;
  const total = active ? countSopItems(active) : 0;
  const done = active ? countCompletedToday(active) : 0;
  const pct = total ? Math.round((done / total) * 100) : 0;

  if (!sops.length) {
    return (
      <div style={empty}>
        <p style={{ margin: 0, color: "#94a3b8", fontSize: 12 }}>
          No checklists yet. Create a Daily SOP to run morning/afternoon workflows with links and progress.
        </p>
        <button type="button" style={primaryBtn} onClick={onCreate}>
          + Create SOP
        </button>
      </div>
    );
  }

  return (
    <div style={shell}>
      <div style={tabs}>
        {sops.map((sop) => (
          <button
            key={sop.id}
            type="button"
            style={sop.id === active?.id ? tabOn : tabOff}
            onClick={() => onSelect(sop.id)}
          >
            {sop.title}
          </button>
        ))}
        <button type="button" style={tabOff} onClick={onCreate}>
          + New
        </button>
      </div>

      {active ? (
        <>
          <div style={header}>
            <div style={{ minWidth: 0 }}>
              <div style={titleRow}>
                <h3 style={title}>{active.title}</h3>
                <span style={badge}>{active.cadence}</span>
                <span style={badge}>Streak {active.streakCount || 0}</span>
              </div>
              <div style={progressTrack} aria-label={`${done} of ${total} complete`}>
                <div style={{ ...progressFill, width: `${pct}%` }} />
              </div>
              <div style={progressMeta}>
                {done} / {total} complete · {pct}%
              </div>
            </div>
            <div style={actions}>
              <SopExportBar sop={active} uid={uid} />
              <button type="button" style={ghostBtn} onClick={() => onEdit(active)}>
                Edit
              </button>
              <button type="button" style={dangerBtn} onClick={() => onDelete(active)}>
                Delete
              </button>
            </div>
          </div>

          <div style={sections}>
            {[...active.sections]
              .sort((a, b) => a.order - b.order)
              .map((section) => {
                const urls = collectSectionUrls(section);
                const items = [...section.items].sort(
                  (a, b) => timeSortKey(a.timeOfDay) - timeSortKey(b.timeOfDay)
                );
                return (
                  <section key={section.id} style={sectionCard}>
                    <div style={sectionHead}>
                      <h4 style={sectionTitle}>{section.title}</h4>
                      {urls.length > 1 ? (
                        <button
                          type="button"
                          style={linkBadge}
                          onClick={() => openAllSectionLinks(active, section.id)}
                        >
                          Open Section Links
                        </button>
                      ) : null}
                    </div>
                    <div style={{ display: "grid", gap: 8 }}>
                      {items.map((item) => (
                        <div key={item.id} style={item.completedToday ? itemDone : itemRow}>
                          <button
                            type="button"
                            style={item.completedToday ? checkOn : checkOff}
                            aria-pressed={item.completedToday}
                            onClick={() => onToggle(active.id, item.id, !item.completedToday)}
                          >
                            {item.completedToday ? "✓" : ""}
                          </button>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={itemLabel}>
                              {item.timeOfDay ? <span style={timeChip}>{item.timeOfDay}</span> : null}
                              <span style={item.completedToday ? labelDone : undefined}>{item.label}</span>
                            </div>
                            {item.note ? <div style={note}>{item.note}</div> : null}
                          </div>
                          {item.url ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={linkBadge}
                            >
                              Open ↗
                            </a>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
          </div>
        </>
      ) : null}
    </div>
  );
}

const shell: CSSProperties = { display: "grid", gap: 14 };
const empty: CSSProperties = {
  display: "grid",
  gap: 12,
  justifyItems: "start",
  padding: "8px 0 4px"
};
const tabs: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 6 };
const tabOff: CSSProperties = {
  background: "#070A0F",
  color: "#94a3b8",
  border: "1px solid #1E293B",
  borderRadius: 999,
  padding: "5px 10px",
  fontSize: 10,
  fontWeight: 700,
  cursor: "pointer"
};
const tabOn: CSSProperties = {
  ...tabOff,
  color: "#F59E0B",
  borderColor: "rgba(245,158,11,0.45)",
  background: "rgba(245,158,11,0.1)"
};
const header: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  alignItems: "flex-start",
  flexWrap: "wrap"
};
const titleRow: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" };
const title: CSSProperties = { margin: 0, fontSize: 15, color: "#f8fafc" };
const badge: CSSProperties = {
  fontSize: 9,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "#F59E0B",
  border: "1px solid rgba(245,158,11,0.35)",
  borderRadius: 999,
  padding: "3px 7px"
};
const progressTrack: CSSProperties = {
  marginTop: 10,
  height: 8,
  borderRadius: 999,
  background: "#1E293B",
  overflow: "hidden",
  width: "min(420px, 100%)"
};
const progressFill: CSSProperties = { height: "100%", background: "#F59E0B", transition: "width 180ms ease" };
const progressMeta: CSSProperties = { marginTop: 6, fontSize: 10, color: "#94a3b8" };
const actions: CSSProperties = { display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" };
const sections: CSSProperties = { display: "grid", gap: 12 };
const sectionCard: CSSProperties = {
  border: "1px solid #1E293B",
  borderRadius: 12,
  padding: 12,
  background: "#070A0F"
};
const sectionHead: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 8,
  alignItems: "center",
  marginBottom: 10
};
const sectionTitle: CSSProperties = { margin: 0, fontSize: 12, color: "#F59E0B", letterSpacing: "0.04em" };
const itemRow: CSSProperties = {
  display: "flex",
  gap: 10,
  alignItems: "flex-start",
  padding: "8px 10px",
  borderRadius: 10,
  border: "1px solid #1E293B",
  background: "#0B0F17"
};
const itemDone: CSSProperties = {
  ...itemRow,
  borderColor: "rgba(16,185,129,0.35)",
  background: "rgba(16,185,129,0.06)"
};
const checkOff: CSSProperties = {
  width: 18,
  height: 18,
  borderRadius: 999,
  border: "1px solid #64748b",
  background: "transparent",
  color: "#0B0F17",
  cursor: "pointer",
  flex: "0 0 auto",
  marginTop: 1
};
const checkOn: CSSProperties = {
  ...checkOff,
  background: "#10B981",
  borderColor: "#10B981",
  color: "#04110c",
  fontSize: 11,
  fontWeight: 700
};
const itemLabel: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: 6,
  alignItems: "center",
  fontSize: 12,
  color: "#e2e8f0"
};
const labelDone: CSSProperties = { textDecoration: "line-through", color: "#94a3b8" };
const timeChip: CSSProperties = {
  fontSize: 9,
  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
  color: "#F59E0B",
  background: "rgba(245,158,11,0.1)",
  borderRadius: 999,
  padding: "2px 6px"
};
const note: CSSProperties = { marginTop: 3, fontSize: 10, color: "#94a3b8" };
const linkBadge: CSSProperties = {
  flex: "0 0 auto",
  textDecoration: "none",
  background: "rgba(245,158,11,0.12)",
  color: "#F59E0B",
  border: "1px solid rgba(245,158,11,0.35)",
  borderRadius: 999,
  padding: "4px 8px",
  fontSize: 10,
  fontWeight: 700,
  cursor: "pointer"
};
const primaryBtn: CSSProperties = {
  background: "#F59E0B",
  color: "#0B0F17",
  border: 0,
  borderRadius: 10,
  padding: "8px 12px",
  fontSize: 11,
  fontWeight: 700,
  cursor: "pointer"
};
const ghostBtn: CSSProperties = {
  background: "transparent",
  color: "#94a3b8",
  border: "1px solid #334155",
  borderRadius: 8,
  padding: "6px 10px",
  fontSize: 10,
  fontWeight: 700,
  cursor: "pointer"
};
const dangerBtn: CSSProperties = { ...ghostBtn, color: "#F87171", borderColor: "rgba(248,113,113,0.35)" };
