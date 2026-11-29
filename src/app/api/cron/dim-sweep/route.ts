import { NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { finalizeCancellation } from "@/lib/dim/membership-service";
import { retryPendingPayouts, sweepStaleSessions } from "@/lib/dim/clock-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function assertCron(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) throw new DimError("FORBIDDEN", "CRON_SECRET not configured", 403);
  const header = req.headers.get("authorization") || "";
  if (header !== `Bearer ${secret}`) {
    throw new DimError("FORBIDDEN", "Invalid cron secret", 403);
  }
}

export async function GET(req: NextRequest) {
  try {
    assertCron(req);
    const closed = await sweepStaleSessions();
    const paid = await retryPendingPayouts();

    // Freeze expiry + cancel-at-period-end finalization
    const db = getAdminDb();
    const now = Date.now();
    const memberships = await db.collectionGroup("dim").where("status", "in", ["frozen", "canceling"]).get();
    let finalized = 0;
    for (const doc of memberships.docs) {
      if (doc.id !== "membership") continue;
      const uid = doc.ref.parent.parent?.id;
      if (!uid) continue;
      const data = doc.data();
      if (data.status === "frozen" && data.freezeEndsAt && new Date(data.freezeEndsAt).getTime() <= now) {
        await finalizeCancellation(uid);
        finalized += 1;
      } else if (
        data.status === "canceling" &&
        data.currentPeriodEnd &&
        new Date(data.currentPeriodEnd).getTime() <= now
      ) {
        await finalizeCancellation(uid);
        finalized += 1;
      }
    }

    return Response.json({ ok: true, closed, paid, finalized });
  } catch (err) {
    return jsonDimError(err);
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
