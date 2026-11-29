import { NextRequest } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { adjustDim } from "@/lib/dim/wallet-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ uid: string }> }
) {
  try {
    const admin = await requireDimAdmin(req);
    const { uid } = await ctx.params;
    const body = (await req.json()) as {
      amount?: number;
      reason?: string;
      idempotencyKey?: string;
    };
    if (!body.reason?.trim()) throw new DimError("INVALID_AMOUNT", "Reason is required");
    if (!body.idempotencyKey) throw new DimError("INVALID_IDEMPOTENCY_KEY", "Idempotency key required");
    const result = await adjustDim({
      userId: uid,
      amount: Number(body.amount),
      reason: body.reason,
      adminUid: admin.uid,
      idempotencyKey: body.idempotencyKey
    });
    await getAdminDb().collection("adminAuditLog").add({
      type: "dim_adjust",
      adminUid: admin.uid,
      targetUid: uid,
      amount: body.amount,
      reason: body.reason,
      idempotencyKey: body.idempotencyKey,
      createdAt: FieldValue.serverTimestamp()
    });
    return Response.json({ ok: true, result });
  } catch (err) {
    return jsonDimError(err);
  }
}
