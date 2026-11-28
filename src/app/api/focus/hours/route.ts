import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireFirebaseUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

function hoursRef(uid: string) {
  return getAdminDb().collection("users").doc(uid).collection("focus").doc("hours");
}

function sanitizeLog(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  Object.entries(raw as Record<string, unknown>).forEach(([key, value]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    const sec = Math.max(0, Math.floor(Number(value) || 0));
    if (sec > 0) out[key] = sec;
  });
  return out;
}

function mergeLogs(a: Record<string, number>, b: Record<string, number>) {
  const out = { ...a };
  Object.keys(b).forEach((key) => {
    out[key] = Math.max(out[key] || 0, b[key] || 0);
  });
  return out;
}

export async function GET(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) return session.error;
  try {
    const snap = await hoursRef(session.uid).get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: true, membershipStart: null, log: {}, updatedAt: null },
        { headers: noStore }
      );
    }
    const data = snap.data() || {};
    return NextResponse.json(
      {
        ok: true,
        membershipStart: data.membershipStart ? String(data.membershipStart) : null,
        log: sanitizeLog(data.log),
        updatedAt: data.updatedAt || null
      },
      { headers: noStore }
    );
  } catch (err) {
    console.error("focus hours GET failed", err);
    return NextResponse.json(
      { ok: false, error: "focus_hours_read_failed", log: {} },
      { status: 500, headers: noStore }
    );
  }
}

export async function PUT(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) return session.error;
  try {
    const body = (await req.json().catch(() => ({}))) as {
      membershipStart?: string;
      log?: Record<string, unknown>;
      merge?: boolean;
    };
    const incoming = sanitizeLog(body.log);
    const membershipStart = String(body.membershipStart || "").trim();
    const ref = hoursRef(session.uid);
    const existing = await ref.get();
    const prev = existing.exists ? (existing.data() || {}) : {};
    const prevLog = sanitizeLog(prev.log);
    const log = body.merge === false ? incoming : mergeLogs(prevLog, incoming);
    const nextMembership =
      (membershipStart && /^\d{4}-\d{2}-\d{2}$/.test(membershipStart)
        ? membershipStart
        : null) ||
      (prev.membershipStart ? String(prev.membershipStart) : null) ||
      Object.keys(log).sort()[0] ||
      null;
    const updatedAt = new Date().toISOString();
    await ref.set(
      {
        membershipStart: nextMembership,
        log,
        updatedAt
      },
      { merge: true }
    );
    return NextResponse.json(
      { ok: true, membershipStart: nextMembership, log, updatedAt },
      { headers: noStore }
    );
  } catch (err) {
    console.error("focus hours PUT failed", err);
    return NextResponse.json(
      { ok: false, error: "focus_hours_write_failed" },
      { status: 500, headers: noStore }
    );
  }
}
