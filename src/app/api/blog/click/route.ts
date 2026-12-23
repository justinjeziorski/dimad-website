import { FieldValue } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { publishedSlugExists } from "@/lib/blog/catalog";
import { BLOG_CLICKS_COLLECTION, isBlogSlug } from "@/lib/blog/posts";
import { getAdminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { slug?: string };
    const slug = String(body.slug || "").trim();
    if (!isBlogSlug(slug) || !(await publishedSlugExists(slug))) {
      return NextResponse.json({ ok: false, error: "unknown_post" }, { status: 400 });
    }

    const ref = getAdminDb().collection(BLOG_CLICKS_COLLECTION).doc(slug);
    await ref.set(
      {
        slug,
        clicks: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    const snap = await ref.get();
    const clicks = Number(snap.data()?.clicks || 0);
    return NextResponse.json({ ok: true, slug, clicks: Number.isFinite(clicks) ? clicks : 1 });
  } catch (error) {
    console.error("POST /api/blog/click failed:", error);
    return NextResponse.json({ ok: false, error: "click_failed" }, { status: 500 });
  }
}
