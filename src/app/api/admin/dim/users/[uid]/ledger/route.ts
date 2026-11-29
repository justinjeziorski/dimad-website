import { NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ uid: string }> }
) {
  try {
    await requireDimAdmin(req);
    const { uid } = await ctx.params;
    const type = req.nextUrl.searchParams.get("type");
    let query = getAdminDb()
      .collection("users")
      .doc(uid)
      .collection("dimTransactions")
      .orderBy("createdAt", "desc")
      .limit(100);
    const snap = await query.get();
    let items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (type) items = items.filter((i) => String((i as { type?: string }).type) === type);
    return Response.json({ ok: true, items });
  } catch (err) {
    return jsonDimError(err);
  }
}
