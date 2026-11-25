import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createGraph, serialize } from "../src/graph.js";
import type { ManifestPage, SiteManifest } from "../src/types.js";

export const SITE = "https://example.com";
const g = createGraph({ url: SITE, name: "Example", logo: "/logo.svg", lang: "en" });

type PageOpts = {
  path: string; kind: string; title: string; description: string; h1: string;
  body?: string; noindex?: boolean; draft?: boolean; nodes?: Record<string, unknown>[]; canonical?: boolean; extraLd?: string;
};

export function pageHtml(p: PageOpts) {
  const url = p.path === "/" ? `${SITE}/` : `${SITE}${p.path}`;
  const graph = g.graph(...(p.nodes ?? [g.webPage({ path: p.path, name: p.title, description: p.description })]));
  return `<!doctype html><html lang="en"><head><title>${p.title}</title>
<meta name="description" content="${p.description}">
${p.noindex || p.canonical === false ? "" : `<link rel="canonical" href="${url}">`}
<meta name="robots" content="${p.noindex ? "noindex, nofollow" : "index, follow"}">
${p.noindex ? "" : `<meta property="og:url" content="${url}">`}
<meta property="og:image" content="${SITE}/og/default.png">
<script type="application/ld+json">${serialize(graph)}</script>${p.extraLd ?? ""}
</head><body><h1>${p.h1}</h1>${p.body ?? ""}<footer><a href="/">Home</a></footer></body></html>`;
}

const D = "A description long enough to pass the seventy character minimum for meta descriptions.";

export function baseSite() {
  const pages: (PageOpts & { file: string })[] = [
    { file: "index.html", path: "/", kind: "home", title: "Example home", description: D, h1: "Example" },
    {
      file: "guides.html", path: "/guides", kind: "hub", title: "Guides", description: D, h1: "Guides",
      body: `<a href="/guides/hello">Hello</a>`,
      nodes: [g.webPage({ path: "/guides", name: "Guides", description: D, type: "CollectionPage", crumbs: true }), g.breadcrumbs("/guides", [{ name: "Home", path: "/" }, { name: "Guides", path: "/guides" }])],
    },
    {
      file: "guides/hello.html", path: "/guides/hello", kind: "article", title: "Hello guide", description: D, h1: "Hello guide",
      body: `<p>Plain words.</p><a href="/guides">Guides</a>`,
      nodes: [
        g.webPage({ path: "/guides/hello", name: "Hello guide", description: D, crumbs: true }),
        g.breadcrumbs("/guides/hello", [{ name: "Home", path: "/" }, { name: "Guides", path: "/guides" }, { name: "Hello guide", path: "/guides/hello" }]),
        g.article({ path: "/guides/hello", headline: "Hello guide", description: D, published: new Date("2026-11-01") }),
      ],
    },
    { file: "404.html", path: "/404", kind: "404", title: "Not found", description: "Not found.", h1: "Not found", noindex: true },
  ];
  return pages;
}

export function writeSite(pages: ReturnType<typeof baseSite>, opts: { showDrafts?: boolean; sitemapPaths?: string[]; extraFiles?: Record<string, string>; manifestEdit?: (m: SiteManifest) => void } = {}) {
  const root = mkdtempSync(join(tmpdir(), "kit-"));
  const dist = join(root, "dist");
  const write = (rel: string, content: string) => {
    mkdirSync(dirname(join(dist, rel)), { recursive: true });
    writeFileSync(join(dist, rel), content);
  };
  for (const p of pages) write(p.file, pageHtml(p));
  write("og/default.png", "png");
  const indexable = pages.filter((p) => !p.noindex && !p.draft).map((p) => p.path);
  const locs = (opts.sitemapPaths ?? indexable).map((p) => `<url><loc>${p === "/" ? `${SITE}/` : SITE + p}</loc></url>`);
  write("sitemap.xml", `<?xml version="1.0"?><urlset>${locs.join("")}</urlset>`);
  const manifest: SiteManifest = {
    site: SITE,
    showDrafts: opts.showDrafts ?? false,
    generatedAt: new Date().toISOString(),
    pages: pages.map<ManifestPage>((p) => ({ path: p.path, kind: p.kind, title: p.title, description: p.description, h1: p.h1, noindex: !!p.noindex, draft: !!p.draft })),
  };
  opts.manifestEdit?.(manifest);
  write("site-manifest.json", JSON.stringify(manifest));
  for (const [rel, content] of Object.entries(opts.extraFiles ?? {})) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  }
  return { root, dist };
}
