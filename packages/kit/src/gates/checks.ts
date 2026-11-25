import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { ignored, norm, resolves, visibleText, walk, type Ctx } from "./model.js";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const kb = (n: number) => Math.round((n / 1024) * 10) / 10;

/** Internal link targets as clean paths, or null for external, mail and in-page links. */
function internalPath(ctx: Ctx, href: string): string | null {
  if (!href || href.startsWith("#") || /^(mailto|tel|javascript|data):/i.test(href)) return null;
  let url: URL;
  try {
    url = new URL(href, ctx.site + "/");
  } catch {
    return null;
  }
  if (url.origin !== new URL(ctx.site).origin) return null;
  return decodeURI(url.pathname);
}

export function checkUrls(ctx: Ctx) {
  const expected = ctx.manifest.pages.filter((p) => !p.draft || ctx.manifest.showDrafts);
  const expectedPaths = new Set(expected.map((p) => p.path));
  for (const p of expected) {
    if (!ctx.pages.has(p.path)) ctx.error("urls", p.path, "listed in the manifest but no page was built");
    if (p.path !== "/" && !p.path.split("/").slice(1).every((s) => SLUG.test(s))) {
      ctx.error("urls", p.path, "not a clean URL (lowercase words joined by hyphens)");
    }
    const segs = p.path.split("/").filter(Boolean);
    for (let i = 1; i < segs.length; i++) {
      const parent = "/" + segs.slice(0, i).join("/");
      if (!ctx.pages.has(parent)) ctx.error("urls", p.path, `parent URL ${parent} has no page (every URL segment needs one)`);
    }
  }
  for (const path of ctx.pages.keys()) {
    if (!expectedPaths.has(path)) ctx.error("urls", path, "built, but not in the route registry or a collection (missing from the manifest)");
  }
  const redirectSources = new Set(ctx.redirects.map((r) => r.from));
  for (const page of ctx.pages.values()) {
    page.$("a[href]").each((_, el) => {
      const href = page.$(el).attr("href") ?? "";
      const path = internalPath(ctx, href);
      if (path === null) return;
      if (ignored(path, ctx.opts)) return;
      if (path !== "/" && path.endsWith("/")) return ctx.error("urls", page.path, `link to ${href} has a trailing slash`);
      if (path.endsWith(".html")) return ctx.error("urls", page.path, `link to ${href} uses .html`);
      if (redirectSources.has(path)) return ctx.error("urls", page.path, `link to ${href} points at a redirect; link to its target`);
      if (!resolves(ctx, path)) ctx.error("urls", page.path, `dead link to ${href}`);
    });
  }
  for (const r of ctx.redirects) {
    if (r.to.startsWith("/") && !resolves(ctx, r.to.split(/[?#]/)[0] ?? r.to)) {
      ctx.error("urls", r.from, `redirect target ${r.to} does not exist`);
    }
  }
}

export function checkMeta(ctx: Ctx) {
  for (const m of ctx.manifest.pages) {
    const page = ctx.pages.get(m.path);
    if (!page) continue;
    const $ = page.$;
    const h1s = $("h1");
    if (h1s.length !== 1) ctx.error("meta", m.path, `has ${h1s.length} H1 elements (needs exactly 1)`);
    else if (norm(h1s.first().text()) !== norm(m.h1)) ctx.error("meta", m.path, `H1 "${norm(h1s.first().text())}" does not match "${m.h1}"`);
    const title = norm($("head > title").text());
    if (!title) ctx.error("meta", m.path, "missing <title>");
    else if (title !== norm(m.title)) ctx.error("meta", m.path, `<title> "${title}" does not match "${m.title}"`);
    else if (title.length > 60) ctx.warn("meta", m.path, `<title> is ${title.length} characters; search results cut at about 60`);
    const desc = norm($('meta[name="description"]').attr("content"));
    if (!desc) ctx.error("meta", m.path, "missing meta description");
    else if (desc !== norm(m.description)) ctx.error("meta", m.path, "meta description does not match the registry or frontmatter");
    else if (m.kind !== "404" && (desc.length < 70 || desc.length > 160)) ctx.error("meta", m.path, `meta description is ${desc.length} characters (70 to 160)`);
    if (!$("html").attr("lang")) ctx.error("meta", m.path, "<html> has no lang attribute");
    const canonical = $('link[rel="canonical"]').attr("href");
    const robots = ($('meta[name="robots"]').attr("content") ?? "").toLowerCase();
    if (m.noindex) {
      if (canonical) ctx.error("meta", m.path, "noindex page must not have a canonical tag");
      if (!robots.includes("noindex")) ctx.error("meta", m.path, "marked noindex but the robots meta does not say noindex");
      continue;
    }
    const expected = m.path === "/" ? `${ctx.site}/` : `${ctx.site}${m.path}`;
    if (canonical !== expected) ctx.error("meta", m.path, `canonical is ${canonical ?? "missing"}, expected ${expected}`);
    const ogUrl = $('meta[property="og:url"]').attr("content");
    if (ogUrl !== expected) ctx.error("meta", m.path, `og:url is ${ogUrl ?? "missing"}, expected ${expected}`);
    const ogImage = $('meta[property="og:image"]').attr("content");
    if (!ogImage || !/^https?:\/\//.test(ogImage)) ctx.error("meta", m.path, "og:image is missing or not an absolute URL");
    else {
      const p = internalPath(ctx, ogImage);
      if (p && !resolves(ctx, p)) ctx.error("meta", m.path, `og:image file ${p} does not exist`);
    }
  }
}

const BASE_TYPES = ["Organization", "WebSite"];
/** A required type is also satisfied by its schema.org subtypes. */
const SUBTYPES: Record<string, string[]> = {
  Article: ["BlogPosting", "NewsArticle", "TechArticle", "Report", "ScholarlyArticle"],
  WebPage: ["AboutPage", "CollectionPage", "FAQPage", "ContactPage", "ItemPage", "ProfilePage", "QAPage", "MedicalWebPage"],
};
export const DEFAULT_REQUIRED: Record<string, string[]> = {
  home: ["WebPage"],
  page: ["WebPage", "BreadcrumbList"],
  about: ["AboutPage", "BreadcrumbList"],
  faq: ["FAQPage", "BreadcrumbList"],
  legal: ["WebPage", "BreadcrumbList"],
  hub: ["CollectionPage", "BreadcrumbList"],
  article: ["Article", "BreadcrumbList"],
  glossary: ["DefinedTerm", "BreadcrumbList"],
  answer: ["FAQPage", "BreadcrumbList"],
  "use-case": ["WebPage", "FAQPage", "BreadcrumbList"],
  integration: ["WebPage", "BreadcrumbList"],
  "404": [],
};

export function checkSchema(ctx: Ctx) {
  const required = { ...DEFAULT_REQUIRED, ...(ctx.opts.requiredSchema ?? {}) };
  const orgId = `${ctx.site}/#organization`;
  for (const m of ctx.manifest.pages) {
    const page = ctx.pages.get(m.path);
    if (!page) continue;
    const blocks = page.$('script[type="application/ld+json"]');
    if (blocks.length !== 1) {
      ctx.error("schema", m.path, `has ${blocks.length} JSON-LD blocks (needs exactly 1 holding one @graph)`);
      if (!blocks.length) continue;
    }
    let data: { "@graph"?: Record<string, unknown>[] };
    try {
      data = JSON.parse(blocks.first().text());
    } catch {
      ctx.error("schema", m.path, "JSON-LD does not parse");
      continue;
    }
    const nodes = Array.isArray(data["@graph"]) ? data["@graph"] : [];
    if (!nodes.length) {
      ctx.error("schema", m.path, "JSON-LD has no @graph");
      continue;
    }
    const types = new Set<string>();
    const ids = new Set<string>();
    const refs: string[] = [];
    const visit = (n: unknown) => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(visit);
      const o = n as Record<string, unknown>;
      const id = typeof o["@id"] === "string" ? (o["@id"] as string) : undefined;
      if (id && Object.keys(o).length === 1) refs.push(id);
      else if (id) ids.add(id);
      for (const t of ([] as unknown[]).concat(o["@type"] ?? [])) if (typeof t === "string") types.add(t);
      Object.entries(o).forEach(([k, v]) => k !== "@context" && visit(v));
    };
    nodes.forEach(visit);
    const orgs = nodes.filter((n) => n["@type"] === "Organization");
    if (orgs.length !== 1 || orgs[0]?.["@id"] !== orgId) ctx.error("schema", m.path, `needs exactly one Organization node with @id ${orgId}`);
    for (const t of [...BASE_TYPES, ...(required[m.kind] ?? [])]) {
      if (!types.has(t) && !(SUBTYPES[t] ?? []).some((sub) => types.has(sub))) ctx.error("schema", m.path, `missing ${t} for a ${m.kind} page`);
    }
    for (const r of refs) if (!ids.has(r)) ctx.error("schema", m.path, `reference to ${r} has no node in the graph`);
  }
}

export function checkSitemap(ctx: Ctx) {
  const file = join(ctx.dist, "sitemap.xml");
  if (!existsSync(file)) return ctx.error("sitemap", undefined, "dist/sitemap.xml is missing");
  const locs = [...readFileSync(file, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.trim());
  const inSitemap = new Set(locs.map((l) => new URL(l).pathname.replace(/(.)\/$/, "$1")));
  for (const l of locs) {
    const path = new URL(l).pathname;
    if (!l.startsWith(ctx.site)) ctx.error("sitemap", path, `sitemap URL ${l} is not on ${ctx.site}`);
    if (!ctx.pages.has(path)) ctx.error("sitemap", path, "in the sitemap but not built");
  }
  for (const m of ctx.manifest.pages) {
    // Drafts never belong in a sitemap, not even on a preview build.
    const indexable = !m.noindex && !m.draft;
    if (indexable && !inSitemap.has(m.path)) ctx.error("sitemap", m.path, "indexable page missing from the sitemap");
    if (!indexable && inSitemap.has(m.path)) ctx.error("sitemap", m.path, "noindex or draft page is in the sitemap");
  }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phraseRe = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(s)}(?![\\p{L}\\p{N}])`, "giu");
const PLACEHOLDERS = [/\bTODO\b/, /\bTBD\b/, /lorem ipsum/i, /\[copy\]/i];

export function checkCompliance(ctx: Ctx) {
  const c = ctx.opts.compliance ?? {};
  const allow = c.allow ?? [];
  const allowed = (path: string, phrase: string) =>
    allow.some((a) => (a.path === path || a.path === "*") && a.phrase.toLowerCase() === phrase.toLowerCase());
  const disclaimer = ctx.manifest.disclaimerPath;
  const disclaimerLive = disclaimer ? ctx.pages.has(disclaimer) : false;
  for (const page of ctx.pages.values()) {
    const text = visibleText(page.$);
    for (const phrase of c.banned ?? []) {
      const hit = text.match(phraseRe(phrase));
      if (hit && !allowed(page.path, phrase)) {
        const i = text.toLowerCase().indexOf(hit[0].toLowerCase());
        ctx.error("compliance", page.path, `banned phrase "${phrase}": "...${text.slice(Math.max(0, i - 40), i + hit[0].length + 40)}..."`);
      }
    }
    for (const word of c.warnWords ?? []) {
      if (phraseRe(word).test(text) && !allowed(page.path, word)) ctx.warn("compliance-words", page.path, `uses "${word}"; check the wording`);
    }
    if (!ctx.manifest.showDrafts) {
      for (const re of PLACEHOLDERS) if (re.test(text)) ctx.error("compliance", page.path, `placeholder text ${re} in production`);
    }
    if (disclaimerLive && disclaimer) {
      const links = page.$("a[href]").toArray().map((el) => internalPath(ctx, page.$(el).attr("href") ?? ""));
      if (!links.includes(disclaimer)) ctx.error("compliance", page.path, `no link to ${disclaimer}`);
    }
  }
}

const TEXT_EXT = new Set([".md", ".mdx", ".astro", ".ts", ".tsx", ".js", ".mjs", ".json", ".css", ".yaml", ".yml", ".html"]);

export function checkStyle(ctx: Ctx) {
  const style = ctx.opts.style ?? {};
  if (style.emDash === false) return;
  for (const dir of style.dirs ?? ["src"]) {
    const abs = join(ctx.root, dir);
    if (!existsSync(abs)) continue;
    for (const file of walk(abs)) {
      if (!TEXT_EXT.has(extname(file)) || statSync(file).size > 1_000_000) continue;
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        if (line.includes("\u2014")) ctx.error("style", undefined, `em dash in ${file.slice(ctx.root.length + 1)}:${i + 1}`);
      });
    }
  }
}

export function checkFreshness(ctx: Ctx) {
  const days = ctx.opts.freshnessDays ?? 60;
  const now = Date.now();
  for (const m of ctx.manifest.pages) {
    const checked = m.dates?.checked;
    if (!checked) continue;
    const age = Math.floor((now - new Date(checked).getTime()) / 86_400_000);
    if (age > days) ctx.warn("freshness", m.path, `checked ${age} days ago (limit ${days}); re-check the facts against the source`);
  }
}

export function checkBudgets(ctx: Ctx) {
  const b = { jsKb: 15, cssKb: 30, htmlKb: 150, imageKb: 200, exempt: [] as string[], ...(ctx.opts.budgets ?? {}) };
  const cache = new Map<string, number>();
  const gz = (path: string) => {
    if (!cache.has(path)) {
      const file = join(ctx.dist, path);
      cache.set(path, existsSync(file) ? gzipSync(readFileSync(file)).length : 0);
    }
    return cache.get(path)!;
  };
  for (const page of ctx.pages.values()) {
    if (b.exempt.includes(page.path)) continue;
    const $ = page.$;
    let js = 0;
    let css = 0;
    $("script").each((_, el) => {
      const s = $(el);
      if (s.attr("type") === "application/ld+json") return;
      const src = s.attr("src");
      if (src) {
        const p = internalPath(ctx, src);
        if (p) js += gz(p);
      } else js += gzipSync(s.text()).length;
    });
    $('link[rel="modulepreload"]').each((_, el) => {
      const p = internalPath(ctx, $(el).attr("href") ?? "");
      if (p) js += gz(p);
    });
    $('link[rel="stylesheet"]').each((_, el) => {
      const p = internalPath(ctx, $(el).attr("href") ?? "");
      if (p) css += gz(p);
    });
    $("style").each((_, el) => {
      css += gzipSync($(el).text()).length;
    });
    if (kb(js) > b.jsKb) ctx.error("budgets", page.path, `first-party JavaScript is ${kb(js)} KB gzipped (budget ${b.jsKb} KB)`);
    if (kb(css) > b.cssKb) ctx.error("budgets", page.path, `CSS is ${kb(css)} KB gzipped (budget ${b.cssKb} KB)`);
    if (kb(page.html.length) > b.htmlKb) ctx.error("budgets", page.path, `HTML is ${kb(page.html.length)} KB (budget ${b.htmlKb} KB)`);
  }
  for (const f of ctx.files) {
    if (!/\.(png|jpe?g|webp|avif|gif|svg)$/i.test(f) || ignored(f, ctx.opts) || b.exempt.some((e) => f.startsWith(e) && e !== "/")) continue;
    const size = statSync(join(ctx.dist, f)).size;
    if (kb(size) > b.imageKb) ctx.error("budgets", f, `image is ${kb(size)} KB (budget ${b.imageKb} KB)`);
  }
}

export function checkProduction(ctx: Ctx) {
  if (ctx.manifest.showDrafts) return;
  for (const m of ctx.manifest.pages) {
    if (m.draft) ctx.error("production", m.path, "draft in a production build");
    const page = ctx.pages.get(m.path);
    const robots = (page?.$('meta[name="robots"]').attr("content") ?? "").toLowerCase();
    if (page && !m.noindex && robots.includes("noindex")) ctx.error("production", m.path, "indexable page sends noindex in production");
  }
}
