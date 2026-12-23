import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { BLOG_POSTS_COLLECTION, isBlogSlug } from "@/lib/blog/posts";
import {
  blocksToBlogHtml,
  estimateReadMinutes,
  htmlToPlainText,
  sanitizeBlogHtml,
  slugifyBlogTitle,
  textToBlogHtml
} from "@/lib/blog/sanitize";
import seedPosts from "@/lib/blog/seed-posts.json";

export type BlogPostStatus = "draft" | "published";

export type BlogPostRecord = {
  slug: string;
  title: string;
  dek: string;
  tag: string;
  date: string;
  readMinutes: number;
  image: string;
  imageAlt: string;
  featured: boolean;
  bodyHtml: string;
  status: BlogPostStatus;
  writingId: string;
  updatedAt: number;
  publishedAt: number | null;
};

export type PublicBlogPost = {
  slug: string;
  title: string;
  dek: string;
  tag: string;
  date: string;
  readMinutes: number;
  image: string;
  imageAlt: string;
  featured: boolean;
  bodyHtml: string;
};

type SeedPost = {
  slug: string;
  title: string;
  dek: string;
  tag: string;
  date: string;
  readMinutes: number;
  image: string;
  imageAlt: string;
  featured?: boolean;
  body?: unknown;
};

const DEFAULT_IMAGE = "/assets/landing-identity-nomad.jpg";

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

function asStatus(value: unknown): BlogPostStatus {
  return value === "published" ? "published" : "draft";
}

function asNumber(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function seedCatalog(): BlogPostRecord[] {
  return (seedPosts as SeedPost[]).map((post) => {
    const bodyHtml = sanitizeBlogHtml(blocksToBlogHtml(post.body));
    return {
      slug: post.slug,
      title: post.title,
      dek: post.dek,
      tag: post.tag,
      date: post.date,
      readMinutes: post.readMinutes,
      image: post.image,
      imageAlt: post.imageAlt,
      featured: Boolean(post.featured),
      bodyHtml,
      status: "published" as const,
      writingId: "",
      updatedAt: Date.parse(post.date + "T00:00:00Z") || Date.now(),
      publishedAt: Date.parse(post.date + "T00:00:00Z") || Date.now()
    };
  });
}

function fromDoc(id: string, data: Record<string, unknown> | undefined): BlogPostRecord | null {
  if (!data) return null;
  const slug = isBlogSlug(String(data.slug || id)) ? String(data.slug || id) : "";
  if (!slug) return null;
  const bodyHtml = sanitizeBlogHtml(String(data.bodyHtml || ""));
  return {
    slug,
    title: String(data.title || "Untitled").trim() || "Untitled",
    dek: String(data.dek || "").trim(),
    tag: String(data.tag || "Travel").trim() || "Travel",
    date: String(data.date || todayStamp()).slice(0, 10),
    readMinutes: Math.max(1, Math.floor(asNumber(data.readMinutes) || estimateReadMinutes(bodyHtml))),
    image: String(data.image || DEFAULT_IMAGE),
    imageAlt: String(data.imageAlt || data.title || "Blog cover"),
    featured: Boolean(data.featured),
    bodyHtml,
    status: asStatus(data.status),
    writingId: String(data.writingId || ""),
    updatedAt: asNumber(data.updatedAt) || Date.now(),
    publishedAt: data.publishedAt == null ? null : asNumber(data.publishedAt) || null
  };
}

export function toPublicPost(post: BlogPostRecord): PublicBlogPost {
  return {
    slug: post.slug,
    title: post.title,
    dek: post.dek,
    tag: post.tag,
    date: post.date,
    readMinutes: post.readMinutes,
    image: post.image,
    imageAlt: post.imageAlt,
    featured: post.featured,
    bodyHtml: post.bodyHtml
  };
}

export async function ensureSeededCatalog() {
  const col = getAdminDb().collection(BLOG_POSTS_COLLECTION);
  const existing = await col.limit(1).get();
  if (!existing.empty) return;
  const batch = getAdminDb().batch();
  for (const post of seedCatalog()) {
    batch.set(col.doc(post.slug), {
      ...post,
      seeded: true,
      updatedAtServer: FieldValue.serverTimestamp()
    });
  }
  await batch.commit();
}

export async function listBlogPosts(includeDrafts: boolean) {
  try {
    await ensureSeededCatalog();
    const snap = await getAdminDb().collection(BLOG_POSTS_COLLECTION).get();
    const posts = snap.docs
      .map((doc) => fromDoc(doc.id, doc.data() as Record<string, unknown>))
      .filter((post): post is BlogPostRecord => Boolean(post))
      .filter((post) => includeDrafts || post.status === "published")
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.updatedAt - a.updatedAt);
    if (posts.length) return posts;
  } catch (error) {
    console.error("listBlogPosts failed", error);
  }
  const fallback = seedCatalog();
  return includeDrafts ? fallback : fallback.filter((post) => post.status === "published");
}

export async function getBlogPost(slug: string, includeDrafts: boolean) {
  if (!isBlogSlug(slug)) return null;
  const posts = await listBlogPosts(includeDrafts);
  return posts.find((post) => post.slug === slug) || null;
}

export async function publishedSlugExists(slug: string) {
  if (!isBlogSlug(slug)) return false;
  const post = await getBlogPost(slug, false);
  return Boolean(post);
}

function normalizeIncoming(input: Record<string, unknown>, previous?: BlogPostRecord | null): BlogPostRecord {
  const title = String(input.title || previous?.title || "Untitled").trim() || "Untitled";
  const requestedSlug = slugifyBlogTitle(String(input.slug || previous?.slug || title));
  const slug = isBlogSlug(requestedSlug) ? requestedSlug : slugifyBlogTitle(title) || `post-${Date.now()}`;
  let bodyHtml = sanitizeBlogHtml(String(input.bodyHtml || previous?.bodyHtml || ""));
  if (!bodyHtml && input.bodyText) bodyHtml = sanitizeBlogHtml(textToBlogHtml(String(input.bodyText)));
  const dek = String(input.dek || input.subtitle || previous?.dek || "").trim();
  const image = String(input.image || input.coverImage || previous?.image || DEFAULT_IMAGE).trim() || DEFAULT_IMAGE;
  return {
    slug,
    title,
    dek,
    tag: String(input.tag || previous?.tag || "Travel").trim() || "Travel",
    date: String(input.date || previous?.date || todayStamp()).slice(0, 10),
    readMinutes: Math.max(1, Math.floor(asNumber(input.readMinutes) || estimateReadMinutes(bodyHtml || title))),
    image,
    imageAlt: String(input.imageAlt || previous?.imageAlt || title).trim() || title,
    featured: Boolean(input.featured ?? previous?.featured),
    bodyHtml,
    status: asStatus(input.status || previous?.status || "draft"),
    writingId: String(input.writingId || previous?.writingId || ""),
    updatedAt: Date.now(),
    publishedAt: previous?.publishedAt || null
  };
}

async function uniqueSlug(desired: string, currentSlug?: string) {
  const posts = await listBlogPosts(true);
  const taken = new Set(posts.map((post) => post.slug).filter((slug) => slug !== currentSlug));
  if (!taken.has(desired)) return desired;
  let i = 2;
  while (taken.has(`${desired}-${i}`)) i += 1;
  return `${desired}-${i}`.slice(0, 80);
}

export async function saveBlogPost(input: Record<string, unknown>, status?: BlogPostStatus) {
  await ensureSeededCatalog();
  const currentSlug = isBlogSlug(String(input.currentSlug || input.slug || ""))
    ? String(input.currentSlug || input.slug)
    : "";
  let previous = currentSlug ? await getBlogPost(currentSlug, true) : null;
  if (!previous && input.writingId) {
    const writingId = String(input.writingId);
    previous = (await listBlogPosts(true)).find((post) => post.writingId === writingId) || null;
  }
  const next = normalizeIncoming(input, previous);
  if (status) next.status = status;
  if (!htmlToPlainText(next.bodyHtml) && next.status === "published") {
    throw new Error("empty_body");
  }
  next.slug = await uniqueSlug(next.slug, previous?.slug);
  if (next.status === "published" && !next.publishedAt) next.publishedAt = Date.now();
  if (next.status === "draft") next.publishedAt = previous?.status === "published" ? previous.publishedAt : next.publishedAt;

  const db = getAdminDb();
  const col = db.collection(BLOG_POSTS_COLLECTION);
  if (previous && previous.slug !== next.slug) {
    await col.doc(previous.slug).delete();
  }
  if (next.featured && next.status === "published") {
    const published = await listBlogPosts(true);
    const batch = db.batch();
    published.forEach((post) => {
      if (post.slug !== next.slug && post.featured) {
        batch.set(col.doc(post.slug), { featured: false }, { merge: true });
      }
    });
    await batch.commit();
  }
  await col.doc(next.slug).set(
    {
      ...next,
      updatedAtServer: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
  return next;
}

export async function setBlogPostStatus(slug: string, status: BlogPostStatus) {
  const post = await getBlogPost(slug, true);
  if (!post) throw new Error("not_found");
  return saveBlogPost({ ...post, currentSlug: slug, status }, status);
}

export async function deleteBlogPost(slug: string) {
  if (!isBlogSlug(slug)) throw new Error("not_found");
  await getAdminDb().collection(BLOG_POSTS_COLLECTION).doc(slug).delete();
}
