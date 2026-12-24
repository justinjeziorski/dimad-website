import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";
import { requireDimAdminAccess } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";
import { uploadBlogCover } from "@/lib/blog/covers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 6 * 1024 * 1024;

function safeStem(value: string) {
  return String(value || "cover")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "cover";
}

async function saveLocalCopy(filename: string, bytes: Buffer) {
  const roots = [
    path.join(process.cwd(), "assets"),
    path.join(process.cwd(), "public", "assets")
  ];
  for (const root of roots) {
    await mkdir(root, { recursive: true });
    await writeFile(path.join(root, filename), bytes);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireDimAdminAccess(req);
    const body = (await req.json().catch(() => ({}))) as {
      dataUrl?: string;
      name?: string;
    };
    const dataUrl = String(body.dataUrl || "");
    const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      return Response.json({ ok: false, message: "Upload a JPEG, PNG, or WebP image." }, { status: 400 });
    }
    const mime = match[1];
    const bytes = Buffer.from(match[2], "base64");
    if (!bytes.length || bytes.length > MAX_BYTES) {
      return Response.json({ ok: false, message: "Keep cover images under 6 MB." }, { status: 400 });
    }
    const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
    const filename = `blog-${safeStem(body.name || "cover")}-${Date.now()}.${ext}`;
    await saveLocalCopy(filename, bytes).catch((error) => {
      console.warn("Blog cover local copy failed", error);
    });
    const url = await uploadBlogCover(bytes, filename, mime);
    return Response.json({ ok: true, url });
  } catch (err) {
    return jsonDimError(err);
  }
}
