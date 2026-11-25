import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { load, type CheerioAPI } from "cheerio";
import type { GateIssue, GateOptions, SiteManifest } from "../types.js";

export interface BuiltPage { path: string; file: string; html: string; $: CheerioAPI }

export interface Ctx {
  dist: string;
  root: string;
  opts: GateOptions;
  manifest: SiteManifest;
  site: string;
  /** Pages the gates check (built HTML outside ignorePaths). */
  pages: Map<string, BuiltPage>;
  /** Every file in dist, as a URL path ("/og/default.png", "/guides.html"). */
  files: Set<string>;
  redirects: { from: string; to: string; status: string }[];
  issues: GateIssue[];
  error(gate: string, path: string | undefined, message: string): void;
  warn(gate: string, path: string | undefined, message: string): void;
}

export function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/** dist/index.html -> "/", dist/guides.html -> "/guides", dist/brand/index.html -> "/brand/". */
export function pathForFile(rel: string): string {
  const r = rel.split(sep).join("/");
  if (r === "index.html") return "/";
  if (r.endsWith("/index.html")) return "/" + r.slice(0, -"index.html".length);
  return "/" + r.replace(/\.html$/, "");
}

export const ignored = (path: string, opts: GateOptions) => (opts.ignorePaths ?? []).some((p) => path.startsWith(p));

export function buildCtx(dist: string, root: string, opts: GateOptions, manifest: SiteManifest): Ctx {
  const issues: GateIssue[] = [];
  const files = new Set<string>();
  const pages = new Map<string, BuiltPage>();
  for (const file of walk(dist)) {
    const rel = relative(dist, file);
    files.add("/" + rel.split(sep).join("/"));
    if (!file.endsWith(".html")) continue;
    const path = pathForFile(rel);
    if (ignored(path, opts)) continue;
    const html = readFileSync(file, "utf8");
    pages.set(path, { path, file, html, $: load(html) });
  }
  const redirectsFile = join(dist, "_redirects");
  const redirects = existsSync(redirectsFile)
    ? readFileSync(redirectsFile, "utf8")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"))
        .map((l) => {
          const [from = "", to = "", status = "301"] = l.split(/\s+/);
          return { from, to, status };
        })
    : [];
  return {
    dist, root, opts, manifest, site: manifest.site.replace(/\/$/, ""), pages, files, redirects, issues,
    error: (gate, path, message) => issues.push({ gate, level: "error", path, message }),
    warn: (gate, path, message) => issues.push({ gate, level: "warning", path, message }),
  };
}

/** Does an internal URL path resolve to something in dist? */
export function resolves(ctx: Ctx, path: string): boolean {
  if (ctx.pages.has(path) || ctx.files.has(path)) return true;
  if (path.endsWith("/") && ctx.files.has(path + "index.html")) return true;
  if (ctx.files.has(path + ".html")) return true;
  return false;
}

export const norm = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export function visibleText($: CheerioAPI): string {
  const body = $("body").clone();
  body.find("script, style, noscript, template").remove();
  return norm(body.text());
}
