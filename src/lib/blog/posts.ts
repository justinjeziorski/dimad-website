export const BLOG_POST_SLUGS = [
  "why-tbilisi-is-becoming-a-hub",
  "how-nomads-actually-make-money",
  "trading-places-west-and-world",
  "ai-making-global-travel-normal"
] as const;

export type BlogPostSlug = (typeof BLOG_POST_SLUGS)[number];

const SLUG_SET = new Set<string>(BLOG_POST_SLUGS);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isBlogPostSlug(value: string): value is BlogPostSlug {
  return SLUG_SET.has(value);
}

export function isBlogSlug(value: string): boolean {
  return Boolean(value) && value.length <= 80 && SLUG_RE.test(value);
}

export const BLOG_CLICKS_COLLECTION = "blogClicks";
export const BLOG_POSTS_COLLECTION = "blogPosts";
