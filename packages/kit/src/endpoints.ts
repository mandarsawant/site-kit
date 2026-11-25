import type { SiteManifest } from "./types.js";

/** Crawlers that get an explicit allow group in robots.txt. */
export const AI_CRAWLERS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User",
  "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot",
] as const;

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const day = (d: Date | string) => (typeof d === "string" ? d : d.toISOString()).slice(0, 10);

export function sitemapXml(rows: readonly { loc: string; lastmod?: Date | string }[]): string {
  const urls = rows.map((r) => `  <url><loc>${xml(r.loc)}</loc>${r.lastmod ? `<lastmod>${day(r.lastmod)}</lastmod>` : ""}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/** Allow everything. To hide a page use noindex, never Disallow: a blocked page cannot show its noindex. */
export function robotsTxt(opts: { site: URL | string; aiCrawlers?: readonly string[]; sitemapPath?: string }): string {
  const groups = (opts.aiCrawlers ?? AI_CRAWLERS).map((ua) => `User-agent: ${ua}\nAllow: /`).join("\n\n");
  const sitemap = new URL(opts.sitemapPath ?? "/sitemap.xml", opts.site).href;
  return `User-agent: *\nAllow: /\n\n${groups}\n\nSitemap: ${sitemap}\n`;
}

/**
 * llms.txt (https://llmstxt.org): an H1, a one-line summary, then sections of links.
 * The home page is always listed first, so the file has a link even before any other page is live.
 */
export function llmsTxt(opts: {
  name: string;
  description: string;
  home: { url: string; title?: string };
  notes?: readonly string[];
  sections: readonly { title: string; items: readonly { title: string; url: string; description: string }[] }[];
}): string {
  const parts = [`# ${opts.name}`, `> ${opts.description}`];
  if (opts.notes?.length) parts.push(opts.notes.join("\n\n"));
  parts.push(`## Start here\n\n- [${opts.home.title ?? opts.name}](${opts.home.url}): ${opts.description}`);
  for (const s of opts.sections) {
    if (!s.items.length) continue;
    parts.push(`## ${s.title}\n\n${s.items.map((i) => `- [${i.title}](${i.url}): ${i.description}`).join("\n")}`);
  }
  return parts.join("\n\n") + "\n";
}

export const manifestJson = (m: SiteManifest) => JSON.stringify(m, null, 2);
