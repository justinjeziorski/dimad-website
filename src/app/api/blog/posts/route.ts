import { NextResponse } from "next/server";
import { listBlogPosts, toPublicPost } from "@/lib/blog/catalog";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const posts = await listBlogPosts(false);
    return NextResponse.json({ ok: true, posts: posts.map(toPublicPost) });
  } catch (error) {
    console.error("GET /api/blog/posts failed:", error);
    return NextResponse.json({ ok: false, posts: [], error: "posts_unavailable" }, { status: 200 });
  }
}
