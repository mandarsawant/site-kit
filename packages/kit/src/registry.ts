import type { Nav, PageEntry } from "./types.js";
export type { Nav, PageEntry, PageKind, Signoff, Status } from "./types.js";

const CLEAN_PATH = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/;

/**
 * Validates the route registry when it is imported, so a mistake fails the build:
 * duplicate or unclean paths, a live page without a sign-off, or a built page missing its SEO fields.
 */
export function defineRegistry<P extends PageEntry>(pages: P[], opts: { requireSignoff?: boolean } = {}) {
  const requireSignoff = opts.requireSignoff ?? true;
  const seen = new Set<string>();
  for (const p of pages) {
    if (seen.has(p.path)) throw new Error(`Route registry: ${p.path} is listed twice`);
    seen.add(p.path);
    if (!CLEAN_PATH.test(p.path)) throw new Error(`Route registry: ${p.path} is not a clean URL (lowercase, hyphens, no trailing slash)`);
    if (p.status === "planned") continue;
    if (!p.title || !p.description || !p.h1) throw new Error(`Route registry: ${p.path} needs a title, description and h1 before it can be built`);
    if (p.title.length > 60) throw new Error(`Route registry: ${p.path} title is ${p.title.length} characters (max 60)`);
    if (p.description.length < 70 || p.description.length > 160) {
      throw new Error(`Route registry: ${p.path} description is ${p.description.length} characters (70 to 160)`);
    }
    if (requireSignoff && p.status === "live" && !p.signoff) throw new Error(`Route registry: ${p.path} is live without a sign-off`);
  }

  const isPublic = (p: P, showDrafts: boolean) => p.status === "live" || (showDrafts && p.status === "draft");
  return {
    pages,
    isPublic,
    page(path: string): P {
      const entry = pages.find((p) => p.path === path);
      if (!entry) throw new Error(`Route registry: ${path} is missing from src/data/pages.ts`);
      return entry;
    },
    nav(place: Exclude<Nav, "both" | "none">, showDrafts: boolean) {
      return pages.filter((p) => isPublic(p, showDrafts) && (p.nav === place || p.nav === "both"));
    },
  };
}
