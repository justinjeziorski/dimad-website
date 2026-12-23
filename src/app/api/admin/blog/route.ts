import { NextRequest } from "next/server";
import { requireDimAdminAccess } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";
import {
  deleteBlogPost,
  listBlogPosts,
  saveBlogPost,
  setBlogPostStatus
} from "@/lib/blog/catalog";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireDimAdminAccess(req);
    const posts = await listBlogPosts(true);
    return Response.json({ ok: true, posts });
  } catch (err) {
    return jsonDimError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireDimAdminAccess(req);
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      slug?: string;
      post?: Record<string, unknown>;
    };
    const action = String(body.action || "save");
    const incoming = (body.post || {}) as Record<string, unknown>;
    const slug = String(body.slug || incoming.slug || incoming.currentSlug || "");

    if (action === "delete") {
      await deleteBlogPost(slug);
      return Response.json({ ok: true });
    }
    if (action === "publish") {
      const post = slug && !incoming.title
        ? await setBlogPostStatus(slug, "published")
        : await saveBlogPost({ ...incoming, currentSlug: incoming.currentSlug || slug }, "published");
      return Response.json({ ok: true, post });
    }
    if (action === "unpublish") {
      const post = slug && !incoming.title
        ? await setBlogPostStatus(slug, "draft")
        : await saveBlogPost({ ...incoming, currentSlug: incoming.currentSlug || slug }, "draft");
      return Response.json({ ok: true, post });
    }

    const post = await saveBlogPost({ ...incoming, currentSlug: incoming.currentSlug || slug });
    return Response.json({ ok: true, post });
  } catch (err) {
    if (err instanceof Error && err.message === "empty_body") {
      return Response.json({ ok: false, error: "empty_body", message: "Add post text before publishing." }, { status: 400 });
    }
    if (err instanceof Error && err.message === "not_found") {
      return Response.json({ ok: false, error: "not_found", message: "Post not found." }, { status: 404 });
    }
    return jsonDimError(err);
  }
}
