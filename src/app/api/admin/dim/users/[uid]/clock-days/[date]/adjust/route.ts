import { NextRequest } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { clockDayRef } from "@/lib/dim/paths";
import { assertSafeInt } from "@/lib/dim/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ uid: string; date: string }> }
) {
  try {
    const admin = await requireDimAdmin(req);
    const { uid, date } = await ctx.params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new DimError("INVALID_AMOUNT", "date must be YYYY-MM-DD");
    }
    const body = (await req.json()) as { deltaSeconds?: number; reason?: string };
    if (!body.reason?.trim()) throw new DimError("INVALID_AMOUNT", "Reason is required");
    assertSafeInt(Number(body.deltaSeconds), "deltaSeconds");
    const delta = Number(body.deltaSeconds);

    const ref = clockDayRef(getAdminDb(), uid, date);
    const beforeSnap = await ref.get();
    const before = Number(beforeSnap.data()?.adminAdjustmentSeconds) || 0;
    const after = before + delta;
    await ref.set(
      {
        adminAdjustmentSeconds: after,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
    await getAdminDb().collection("adminAuditLog").add({
      type: "clock_day_adjust",
      adminUid: admin.uid,
      targetUid: uid,
      date,
      deltaSeconds: delta,
      before,
      after,
      reason: body.reason.trim(),
      createdAt: FieldValue.serverTimestamp()
    });
    return Response.json({ ok: true, before, after });
  } catch (err) {
    return jsonDimError(err);
  }
}
