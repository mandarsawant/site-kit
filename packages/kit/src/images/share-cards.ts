// `site-images og`: a share card (og:image) for every article: a 1200 x 630 JPEG at public/og/<hub>/<slug>.jpg.
// The site's article layout uses it when the file exists, else the site's default card.
//
// It builds the site with SHOW_DRAFTS=true (so drafts get cards too), opens each article page and replaces its
// body with the card. The card keeps the page's styles, so it takes the site's own colours and fonts from its
// tokens (--bg, --ink, --muted, --accent, --font-sans, --font-display). It shows the brand (og:site_name), the
// hub's name, the article's H1 and the site's address. No date: shared cards are cached.
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SiteManifest } from "../types.js";
import { build, launch, readManifest, serve } from "./lib.js";

// Functions passed to page.evaluate() run in the browser.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const document: any;

export interface CardJob {
  /** The article's URL path. */
  path: string;
  /** The card's path inside public/. */
  file: string;
  /** The hub's name, shown above the title. */
  kind: string;
  /** The line at the bottom: the site's address and the hub. */
  foot: string;
}

/** One card per article page in the manifest. */
export function shareCardJobs(manifest: SiteManifest): CardJob[] {
  const host = new URL(manifest.site).host;
  const hubs = new Map(manifest.pages.filter((p) => p.kind === "hub").map((p) => [p.path, p.h1]));
  return manifest.pages
    .filter((p) => p.kind === "article")
    .map((p) => {
      const hub = p.path.split("/")[1] ?? "";
      return { path: p.path, file: `og${p.path}.jpg`, kind: hubs.get(`/${hub}`) ?? hub, foot: `${host}/${hub}` };
    });
}

/** Cards in public/og/<hub>/ whose article no longer exists, for the hubs in the manifest. */
export function orphanCards(publicDir: string, manifest: SiteManifest, jobs: readonly CardJob[]): string[] {
  const keep = new Set(jobs.map((j) => j.file));
  const hubs = new Set(manifest.pages.filter((p) => p.kind === "hub").map((p) => p.path.slice(1)));
  for (const j of jobs) hubs.add(j.path.split("/")[1] ?? "");
  const out: string[] = [];
  for (const hub of hubs) {
    const dir = join(publicDir, "og", hub);
    if (!hub || !existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const file = `og/${hub}/${name}`;
      if (name.endsWith(".jpg") && !keep.has(file)) out.push(file);
    }
  }
  return out;
}

const CARD_CSS = `
html, body.kit-card-body { margin: 0 !important; padding: 0 !important; width: 1200px; height: 630px; overflow: hidden; background: var(--bg, #fff); }
.kit-card { box-sizing: border-box; width: 1200px; height: 630px; padding: 64px 72px; display: flex; flex-direction: column;
  border-top: 12px solid var(--accent, #1f4fd8); background: var(--bg, #fff); color: var(--ink, #1b1c1e);
  font-family: var(--font-sans, system-ui, sans-serif); overflow-wrap: break-word; }
.kit-card-brand { font-size: 30px; font-weight: 650; letter-spacing: -0.01em; }
.kit-card-kind { margin-top: 64px; font-size: 22px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent, #1f4fd8); }
.kit-card-title { margin-top: 18px; font-family: var(--font-display, var(--font-sans, system-ui, sans-serif)); font-size: 64px; font-weight: 650;
  line-height: 1.1; letter-spacing: -0.015em; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; text-wrap: balance; }
.kit-card-foot { margin-top: auto; font-size: 24px; color: var(--muted, #5b5e64); }
`;

/** Runs in the browser on the built article page: keeps its <head> (styles and fonts) and swaps the body for the card. */
function drawCard(arg: { brand: string; kind: string; title: string; foot: string; css: string }) {
  const el = (cls: string, text: string) => {
    const e = document.createElement("div");
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const style = document.createElement("style");
  style.textContent = arg.css;
  document.head.append(style);
  const card = el("kit-card", "");
  card.append(el("kit-card-brand", arg.brand), el("kit-card-kind", arg.kind), el("kit-card-title", arg.title), el("kit-card-foot", arg.foot));
  document.body.replaceChildren(card);
  document.body.className = "kit-card-body";
  document.documentElement.scrollTo(0, 0);
}

export async function drawShareCards(opts: { root: string; dark?: boolean }) {
  const { root, dark = false } = opts;
  build(root, { SHOW_DRAFTS: "true" });
  const dist = join(root, "dist");
  const manifest = readManifest(root, dist);
  const jobs = shareCardJobs(manifest);
  if (!jobs.length) throw new Error("No article pages in this build, so there are no cards to draw.");

  const { server, origin } = await serve(dist);
  const chrome = await launch(root);
  try {
    const context = await chrome.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light" });
    const page = await context.newPage();
    for (const job of jobs) {
      await page.goto(origin + job.path, { waitUntil: "networkidle" });
      const found = await page.evaluate(() => ({
        title: (document.querySelector("h1")?.textContent ?? "").replace(/\s+/g, " ").trim(),
        brand: document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ?? "",
      }));
      if (!found.title) throw new Error(`${job.path} has no H1 to put on its card`);
      await page.evaluate(drawCard, { brand: found.brand || new URL(manifest.site).host, kind: job.kind, title: found.title, foot: job.foot, css: CARD_CSS });
      await page.evaluate("document.fonts.ready");
      const file = join(root, "public", job.file);
      mkdirSync(dirname(file), { recursive: true });
      await page.screenshot({ path: file, type: "jpeg", quality: 86, clip: { x: 0, y: 0, width: 1200, height: 630 } });
      console.log(`public/${job.file}  ${found.title}`);
    }
    await context.close();
  } finally {
    await chrome.close();
    server.close();
  }

  for (const file of orphanCards(join(root, "public"), manifest, jobs)) {
    rmSync(join(root, "public", file));
    console.log(`removed public/${file}: no article has this address any more`);
  }
  console.log(`\n${jobs.length} ${jobs.length === 1 ? "card" : "cards"}. Now run: npm run build`);
}
