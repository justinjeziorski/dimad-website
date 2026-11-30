"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { parseSmartPaste } from "@/lib/sops/parseSmartPaste";
import {
  emptySop,
  newSopId,
  type SopCadence,
  type SopSection,
  type SopTemplate
} from "@/lib/sops/types";

type Props = {
  open: boolean;
  initial?: SopTemplate | null;
  onClose: () => void;
  onSave: (sop: SopTemplate) => Promise<void> | void;
};

const CADENCES: SopCadence[] = ["daily", "weekdays", "weekly", "monthly", "once"];
const TIME_PRESETS = ["", "Morning", "Afternoon", "Evening", "09:00", "12:00", "18:00"];

export default function SopBuilder({ open, initial, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<SopTemplate>(() => emptySop());
  const [smartOn, setSmartOn] = useState(false);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setDraft(initial ? structuredClone(initial) : emptySop());
    setSmartOn(false);
    setPaste("");
    setError("");
  }, [open, initial]);

  if (!open) return null;

  function updateSection(sectionId: string, patch: Partial<SopSection>) {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section
      )
    }));
  }

  function addSection() {
    setDraft((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: newSopId("sec"),
          title: `Section ${prev.sections.length + 1}`,
          order: prev.sections.length,
          items: []
        }
      ]
    }));
  }

  function removeSection(sectionId: string) {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections
        .filter((section) => section.id !== sectionId)
        .map((section, index) => ({ ...section, order: index }))
    }));
  }

  function moveSection(sectionId: string, dir: -1 | 1) {
    setDraft((prev) => {
      const rows = [...prev.sections].sort((a, b) => a.order - b.order);
      const idx = rows.findIndex((row) => row.id === sectionId);
      const swap = idx + dir;
      if (idx < 0 || swap < 0 || swap >= rows.length) return prev;
      const tmp = rows[idx];
      rows[idx] = rows[swap];
      rows[swap] = tmp;
      return { ...prev, sections: rows.map((row, order) => ({ ...row, order })) };
    });
  }

  function addItem(sectionId: string) {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              items: [
                ...section.items,
                {
                  id: newSopId("item"),
                  label: "",
                  completedToday: false
                }
              ]
            }
          : section
      )
    }));
  }

  function updateItem(
    sectionId: string,
    itemId: string,
    patch: Partial<SopSection["items"][number]>
  ) {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              items: section.items.map((item) =>
                item.id === itemId ? { ...item, ...patch } : item
              )
            }
          : section
      )
    }));
  }

  function removeItem(sectionId: string, itemId: string) {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) =>
        section.id === sectionId
          ? { ...section, items: section.items.filter((item) => item.id !== itemId) }
          : section
      )
    }));
  }

  function moveItem(sectionId: string, itemId: string, dir: -1 | 1) {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) => {
        if (section.id !== sectionId) return section;
        const rows = [...section.items];
        const idx = rows.findIndex((row) => row.id === itemId);
        const swap = idx + dir;
        if (idx < 0 || swap < 0 || swap >= rows.length) return section;
        const tmp = rows[idx];
        rows[idx] = rows[swap];
        rows[swap] = tmp;
        return { ...section, items: rows };
      })
    }));
  }

  function applySmartPaste() {
    const sections = parseSmartPaste(paste);
    setDraft((prev) => ({
      ...prev,
      sections: sections.length ? sections : prev.sections
    }));
    setSmartOn(false);
  }

  async function handleSave() {
    setError("");
    const title = draft.title.trim();
    if (!title) {
      setError("SOP title is required.");
      return;
    }
    const cleaned: SopTemplate = {
      ...draft,
      title,
      sections: draft.sections
        .map((section, order) => ({
          ...section,
          title: section.title.trim() || `Section ${order + 1}`,
          order,
          items: section.items
            .map((item) => ({
              ...item,
              label: item.label.trim(),
              url: item.url?.trim() || undefined,
              note: item.note?.trim() || undefined,
              timeOfDay: item.timeOfDay?.trim() || undefined
            }))
            .filter((item) => item.label)
        }))
        .filter((section) => section.items.length || section.title)
    };
    if (!cleaned.sections.length) {
      setError("Add at least one section with checklist items.");
      return;
    }
    for (const section of cleaned.sections) {
      for (const item of section.items) {
        if (item.url) {
          try {
            const u = new URL(item.url);
            if (u.protocol !== "https:") throw new Error("https only");
          } catch {
            setError(`Invalid https link on “${item.label}”.`);
            return;
          }
        }
      }
    }
    setBusy(true);
    try {
      await onSave(cleaned);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save SOP.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={overlay} onMouseDown={onClose}>
      <div style={drawer} onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-label="Create or edit SOP">
        <div style={drawerHead}>
          <div>
            <div style={eyebrow}>{initial ? "Edit SOP" : "Create SOP"}</div>
            <h3 style={drawerTitle}>Daily Checklists & SOPs</h3>
          </div>
          <button type="button" style={ghostBtn} onClick={onClose}>
            Close
          </button>
        </div>

        <div style={drawerBody}>
          <label style={field}>
            <span style={label}>SOP Title</span>
            <input
              style={input}
              value={draft.title}
              onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="Dimad SOP"
            />
          </label>

          <label style={field}>
            <span style={label}>Cadence</span>
            <select
              style={input}
              value={draft.cadence}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, cadence: event.target.value as SopCadence }))
              }
            >
              {CADENCES.map((cadence) => (
                <option key={cadence} value={cadence}>
                  {cadence}
                </option>
              ))}
            </select>
          </label>

          <div style={smartRow}>
            <button
              type="button"
              style={smartOn ? toggleOn : toggleOff}
              onClick={() => setSmartOn((v) => !v)}
              aria-pressed={smartOn}
            >
              Smart Paste / AI Generate
            </button>
          </div>

          {smartOn ? (
            <div style={smartBox}>
              <textarea
                style={textarea}
                rows={7}
                value={paste}
                onChange={(event) => setPaste(event.target.value)}
                placeholder={`# Morning Usage & Cost Checks\n- 09:00 Check OpenRouter https://openrouter.ai/activity\n- Confirm Firebase spend\n\n# Afternoon Ops\n- Review inbox`}
              />
              <button type="button" style={primaryBtn} onClick={applySmartPaste} disabled={!paste.trim()}>
                Generate SOP structure
              </button>
            </div>
          ) : null}

          <div style={sectionList}>
            {[...draft.sections]
              .sort((a, b) => a.order - b.order)
              .map((section, sectionIndex) => (
                <div key={section.id} style={sectionCard}>
                  <div style={sectionHead}>
                    <input
                      style={{ ...input, flex: 1 }}
                      value={section.title}
                      onChange={(event) => updateSection(section.id, { title: event.target.value })}
                      placeholder="Section header"
                    />
                    <button type="button" style={iconBtn} onClick={() => moveSection(section.id, -1)} disabled={sectionIndex === 0}>
                      ↑
                    </button>
                    <button
                      type="button"
                      style={iconBtn}
                      onClick={() => moveSection(section.id, 1)}
                      disabled={sectionIndex === draft.sections.length - 1}
                    >
                      ↓
                    </button>
                    <button type="button" style={dangerBtn} onClick={() => removeSection(section.id)}>
                      Remove
                    </button>
                  </div>

                  <div style={{ display: "grid", gap: 8 }}>
                    {section.items.map((item, itemIndex) => (
                      <div key={item.id} style={itemRow}>
                        <select
                          style={{ ...input, width: 120 }}
                          value={item.timeOfDay || ""}
                          onChange={(event) =>
                            updateItem(section.id, item.id, { timeOfDay: event.target.value || undefined })
                          }
                        >
                          {TIME_PRESETS.map((preset) => (
                            <option key={preset || "none"} value={preset}>
                              {preset || "No time"}
                            </option>
                          ))}
                        </select>
                        <input
                          style={{ ...input, flex: 1.4 }}
                          value={item.label}
                          onChange={(event) => updateItem(section.id, item.id, { label: event.target.value })}
                          placeholder="Checklist item *"
                        />
                        <input
                          style={{ ...input, flex: 1.2 }}
                          value={item.url || ""}
                          onChange={(event) => updateItem(section.id, item.id, { url: event.target.value })}
                          placeholder="https:// link"
                        />
                        <input
                          style={{ ...input, flex: 1 }}
                          value={item.note || ""}
                          onChange={(event) => updateItem(section.id, item.id, { note: event.target.value })}
                          placeholder="Note"
                        />
                        <button type="button" style={iconBtn} onClick={() => moveItem(section.id, item.id, -1)} disabled={itemIndex === 0}>
                          ↑
                        </button>
                        <button
                          type="button"
                          style={iconBtn}
                          onClick={() => moveItem(section.id, item.id, 1)}
                          disabled={itemIndex === section.items.length - 1}
                        >
                          ↓
                        </button>
                        <button type="button" style={dangerBtn} onClick={() => removeItem(section.id, item.id)}>
                          ×
                        </button>
                      </div>
                    ))}
                  </div>

                  <button type="button" style={ghostBtn} onClick={() => addItem(section.id)}>
                    + Add checklist item
                  </button>
                </div>
              ))}
          </div>

          <button type="button" style={ghostBtn} onClick={addSection}>
            + Add section header
          </button>

          {error ? <p style={errorText}>{error}</p> : null}
        </div>

        <div style={drawerFoot}>
          <button type="button" style={ghostBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="button" style={primaryBtn} onClick={() => void handleSave()} disabled={busy}>
            {busy ? "Saving…" : initial ? "Save SOP" : "Create SOP"}
          </button>
        </div>
      </div>
    </div>
  );
}

const overlay: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 80,
  background: "rgba(6, 9, 17, 0.72)",
  display: "flex",
  justifyContent: "flex-end"
};

const drawer: CSSProperties = {
  width: "min(720px, 100vw)",
  height: "100%",
  background: "#0B0F17",
  borderLeft: "1px solid #1E293B",
  display: "flex",
  flexDirection: "column",
  color: "#e2e8f0"
};

const drawerHead: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: 12,
  padding: "16px 18px",
  borderBottom: "1px solid #1E293B"
};

const drawerBody: CSSProperties = {
  flex: 1,
  overflow: "auto",
  padding: 18,
  display: "grid",
  gap: 14,
  alignContent: "start"
};

const drawerFoot: CSSProperties = {
  display: "flex",
  justifyContent: "flex-end",
  gap: 8,
  padding: 16,
  borderTop: "1px solid #1E293B"
};

const eyebrow: CSSProperties = {
  color: "#F59E0B",
  fontSize: 10,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  fontFamily: '"JetBrains Mono", ui-monospace, monospace'
};

const drawerTitle: CSSProperties = { margin: "4px 0 0", fontSize: 16, color: "#f8fafc" };

const field: CSSProperties = { display: "grid", gap: 6 };
const label: CSSProperties = { fontSize: 10, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" };

const input: CSSProperties = {
  background: "#070A0F",
  border: "1px solid #1E293B",
  borderRadius: 10,
  color: "#e2e8f0",
  padding: "8px 10px",
  fontSize: 12,
  outline: "none"
};

const textarea: CSSProperties = { ...input, resize: "vertical", fontFamily: "ui-monospace, monospace" };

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
  borderRadius: 10,
  padding: "8px 12px",
  fontSize: 11,
  fontWeight: 600,
  cursor: "pointer"
};

const dangerBtn: CSSProperties = {
  ...ghostBtn,
  color: "#F87171",
  borderColor: "rgba(248,113,113,0.35)",
  padding: "6px 8px"
};

const iconBtn: CSSProperties = { ...ghostBtn, padding: "6px 8px", minWidth: 32 };

const smartRow: CSSProperties = { display: "flex" };
const toggleOff: CSSProperties = { ...ghostBtn };
const toggleOn: CSSProperties = {
  ...primaryBtn,
  background: "rgba(245,158,11,0.15)",
  color: "#F59E0B",
  border: "1px solid rgba(245,158,11,0.45)"
};

const smartBox: CSSProperties = { display: "grid", gap: 8 };
const sectionList: CSSProperties = { display: "grid", gap: 12 };
const sectionCard: CSSProperties = {
  border: "1px solid #1E293B",
  borderRadius: 12,
  padding: 12,
  display: "grid",
  gap: 10,
  background: "#070A0F"
};
const sectionHead: CSSProperties = { display: "flex", gap: 6, alignItems: "center" };
const itemRow: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" };
const errorText: CSSProperties = { margin: 0, color: "#F87171", fontSize: 12 };
