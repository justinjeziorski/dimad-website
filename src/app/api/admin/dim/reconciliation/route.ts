import { NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireDimAdmin(req);
    const snap = await getAdminDb()
      .collection("reconciliationRuns")
      .orderBy("finish", "desc")
      .limit(10)
      .get();
    return Response.json({
      ok: true,
      runs: snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
