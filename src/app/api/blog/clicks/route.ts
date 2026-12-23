import { NextResponse } from "next/server";
import { listBlogPosts } from "@/lib/blog/catalog";
import { BLOG_CLICKS_COLLECTION, isBlogSlug } from "@/lib/blog/posts";
import { getAdminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const clicks: Record<string, number> = {};

  try {
    const posts = await listBlogPosts(false);
    for (const post of posts) clicks[post.slug] = 0;

    const snap = await getAdminDb().collection(BLOG_CLICKS_COLLECTION).get();
    snap.forEach((doc) => {
      if (!isBlogSlug(doc.id)) return;
      const value = Number(doc.data()?.clicks || 0);
      clicks[doc.id] = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
    });
    return NextResponse.json({ clicks });
  } catch (error) {
    console.error("GET /api/blog/clicks failed:", error);
    return NextResponse.json({ clicks, error: "clicks_unavailable" }, { status: 200 });
  }
}
