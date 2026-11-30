"use client";

import { useState, type CSSProperties } from "react";
import {
  downloadSopDocx,
  downloadSopPdf,
  saveSopToDimDrive,
  saveSopToWriteSpace
} from "@/lib/sops/export";
import type { SopTemplate } from "@/lib/sops/types";

type Props = {
  sop: SopTemplate;
  uid: string | null;
};

export default function SopExportBar({ sop, uid }: Props) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      setStatus(ok);
      setOpen(false);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ position: "relative" }}>
      <button type="button" style={btn} onClick={() => setOpen((v) => !v)} disabled={busy}>
        Export ▾
      </button>
      {open ? (
        <div style={menu} role="menu">
          <button
            type="button"
            style={item}
            onClick={() => void run(() => downloadSopPdf(sop), "PDF downloaded")}
          >
            Download PDF
          </button>
          <button
            type="button"
            style={item}
            onClick={() => void run(() => downloadSopDocx(sop), "Word downloaded")}
          >
            Download Word (.docx)
          </button>
          <button
            type="button"
            style={item}
            disabled={!uid}
            onClick={() =>
              void run(async () => {
                if (!uid) throw new Error("Sign in to save to WriteSpace");
                await saveSopToWriteSpace(uid, sop);
              }, "Saved to WriteSpace")
            }
          >
            Save to WriteSpace
          </button>
          <button
            type="button"
            style={item}
            disabled={!uid}
            onClick={() =>
              void run(async () => {
                if (!uid) throw new Error("Sign in to save to dimDrive");
                await saveSopToDimDrive(uid, sop);
              }, "Saved to dimDrive / SOPs")
            }
          >
            Save to dimDrive
          </button>
        </div>
      ) : null}
      {status ? <div style={statusText}>{status}</div> : null}
    </div>
  );
}

const btn: CSSProperties = {
  background: "rgba(245,158,11,0.12)",
  color: "#F59E0B",
  border: "1px solid rgba(245,158,11,0.4)",
  borderRadius: 8,
  padding: "6px 10px",
  fontSize: 10,
  fontWeight: 700,
  cursor: "pointer"
};

const menu: CSSProperties = {
  position: "absolute",
  right: 0,
  top: "calc(100% + 6px)",
  zIndex: 20,
  minWidth: 190,
  background: "#070A0F",
  border: "1px solid #1E293B",
  borderRadius: 10,
  overflow: "hidden",
  boxShadow: "0 16px 36px rgba(0,0,0,0.45)"
};

const item: CSSProperties = {
  width: "100%",
  textAlign: "left",
  background: "transparent",
  color: "#e2e8f0",
  border: 0,
  padding: "9px 12px",
  fontSize: 11,
  cursor: "pointer"
};

const statusText: CSSProperties = {
  position: "absolute",
  right: 0,
  top: "calc(100% + 44px)",
  fontSize: 10,
  color: "#94a3b8",
  whiteSpace: "nowrap"
};
