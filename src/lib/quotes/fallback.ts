import type { QuoteFields } from "./types";

/** Single hardcoded emergency fallback when today's Firestore doc is missing. */
export const EMERGENCY_FALLBACK_QUOTE: QuoteFields = {
  quote:
    "Man is condemned to be free; because once thrown into the world, he is responsible for everything he does.",
  author: "Jean-Paul Sartre",
  context: "French Philosopher"
};
