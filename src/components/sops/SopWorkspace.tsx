"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import SopBuilder from "@/components/sops/SopBuilder";
import SopRunner from "@/components/sops/SopRunner";
import { deleteSop, getSopsAuth, listSops, saveSop, toggleSopItem } from "@/lib/sops/firestore";
import { resetCompletedIfStale, type SopTemplate } from "@/lib/sops/types";

export default function SopWorkspace() {
  const [uid, setUid] = useState<string | null>(null);
  const [sops, setSops] = useState<SopTemplate[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<SopTemplate | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const auth = getSopsAuth();
    const unsub = auth.onAuthStateChanged((user) => {
      setUid(user?.uid || null);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void (async () => {
      try {
        const rows = await listSops(uid);
        if (!alive) return;
        const normalized = rows.map((row) => resetCompletedIfStale(row));
        // Persist auto-resets when signed in
        if (uid) {
          for (let i = 0; i < rows.length; i += 1) {
            if (normalized[i] !== rows[i]) await saveSop(uid, normalized[i]);
          }
        }
        setSops(normalized);
        setActiveId((prev) => prev || normalized[0]?.id || null);
        setError("");
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : "Could not load SOPs");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [uid]);

  const active = useMemo(
    () => sops.find((sop) => sop.id === activeId) || sops[0] || null,
    [sops, activeId]
  );

  async function handleSave(sop: SopTemplate) {
    const saved = await saveSop(uid, sop);
    setSops((prev) => {
      const idx = prev.findIndex((row) => row.id === saved.id);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
    setActiveId(saved.id);
  }

  async function handleToggle(sopId: string, itemId: string, completed: boolean) {
    const sop = sops.find((row) => row.id === sopId);
    if (!sop) return;
    const next = await toggleSopItem(uid, sop, itemId, completed);
    setSops((prev) => prev.map((row) => (row.id === next.id ? next : row)));
  }

  async function handleDelete(sop: SopTemplate) {
    if (!window.confirm(`Delete “${sop.title}”?`)) return;
    await deleteSop(uid, sop.id);
    setSops((prev) => {
      const next = prev.filter((row) => row.id !== sop.id);
      setActiveId(next[0]?.id || null);
      return next;
    });
  }

  return (
    <div style={shell}>
      <div style={top}>
        <div>
          <div style={eyebrow}>Daily Checklists & SOPs</div>
          <p style={sub}>
            Run sectioned checklists with timed items, quick links, streaks, and exports.
            {!uid ? " Sign in to sync across devices." : ""}
          </p>
        </div>
        <button
          type="button"
          style={primaryBtn}
          onClick={() => {
            setEditing(null);
            setBuilderOpen(true);
          }}
        >
          + Create / Edit SOP
        </button>
      </div>

      {loading ? <p style={muted}>Loading checklists…</p> : null}
      {error ? <p style={err}>{error}</p> : null}

      {!loading ? (
        <SopRunner
          sops={sops}
          activeId={active?.id || null}
          uid={uid}
          onSelect={setActiveId}
          onToggle={(sopId, itemId, completed) => void handleToggle(sopId, itemId, completed)}
          onCreate={() => {
            setEditing(null);
            setBuilderOpen(true);
          }}
          onEdit={(sop) => {
            setEditing(sop);
            setBuilderOpen(true);
          }}
          onDelete={(sop) => void handleDelete(sop)}
        />
      ) : null}

      <SopBuilder
        open={builderOpen}
        initial={editing}
        onClose={() => {
          setBuilderOpen(false);
          setEditing(null);
        }}
        onSave={handleSave}
      />
    </div>
  );
}

const shell: CSSProperties = { display: "grid", gap: 14 };
const top: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  alignItems: "flex-start",
  flexWrap: "wrap"
};
const eyebrow: CSSProperties = {
  color: "#F59E0B",
  fontSize: 10,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
  fontWeight: 700
};
const sub: CSSProperties = { margin: "6px 0 0", color: "#94a3b8", fontSize: 11, maxWidth: 520 };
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
const muted: CSSProperties = { margin: 0, color: "#94a3b8", fontSize: 12 };
const err: CSSProperties = { margin: 0, color: "#F87171", fontSize: 12 };
