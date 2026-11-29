import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { getAdminDb } from "@/lib/firebase/admin";
import { DimError, jsonDimError } from "@/lib/dim/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) {
      throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
    }
    const cursor = req.nextUrl.searchParams.get("cursor");
    const limit = Math.min(50, Math.max(1, Number(req.nextUrl.searchParams.get("limit") || 20) || 20));
    let query = getAdminDb()
      .collection("users")
      .doc(auth.uid)
      .collection("dimTransactions")
      .orderBy("createdAt", "desc")
      .limit(limit);

    if (cursor) {
      const cursorSnap = await getAdminDb()
        .collection("users")
        .doc(auth.uid)
        .collection("dimTransactions")
        .doc(cursor)
        .get();
      if (cursorSnap.exists) {
        query = query.startAfter(cursorSnap);
      }
    }

    const snap = await query.get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const nextCursor = snap.docs.length === limit ? snap.docs[snap.docs.length - 1]!.id : null;

    return Response.json({ ok: true, items, nextCursor });
  } catch (err) {
    return jsonDimError(err);
  }
}
