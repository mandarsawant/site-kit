// Shared by `site-images figures` and `site-images og`: build the site, serve dist/ on 127.0.0.1 and open Chrome.
// They run on a developer's machine after a content change, never in CI or the deploy build.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import { extname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { SiteManifest } from "../types.js";

/**
 * `astro build` in the site, with extra environment variables. The gates are skipped: these builds only feed the
 * capture, and the site's own `npm run build` afterwards runs them.
 */
export function build(root: string, env: Record<string, string>) {
  const r = spawnSync("npx", ["astro", "build"], { cwd: root, stdio: "inherit", env: { ...process.env, SKIP_GATES: "1", ...env } });
  if (r.status !== 0) throw new Error("astro build failed (see above)");
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".otf": "font/otf",
  ".ttf": "font/ttf",
};

/** The file a URL path maps to in dist/, served the way Netlify serves it: /guides/x is guides/x.html. */
export function fileFor(dir: string, urlPath: string): string | undefined {
  const base = resolve(dir);
  return [join(base, urlPath), join(base, `${urlPath}.html`), join(base, urlPath, "index.html")].find(
    (f) => (f === base || f.startsWith(base + sep)) && existsSync(f) && statSync(f).isFile(),
  );
}

export function serve(dir: string, port = 4331): Promise<{ server: Server; origin: string }> {
  const server = createServer((req, res) => {
    const file = fileFor(dir, decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname));
    if (!file) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(port, "127.0.0.1", () => ok({ server, origin: `http://127.0.0.1:${port}` }));
  });
}

/** A package installed in the site (not in this kit): @playwright/test and sharp are the site's dependencies. */
export async function fromSite<T>(root: string, name: string): Promise<T> {
  let path: string;
  try {
    path = createRequire(join(root, "package.json")).resolve(name);
  } catch {
    throw new Error(`${name} is not installed in this site. Run: npm install --save-dev ${name}`);
  }
  const mod = (await import(pathToFileURL(path).href)) as Record<string, unknown>;
  // A CommonJS package arrives as `default`: a function (sharp) or an object of exports (Playwright).
  const cjs = mod.default;
  if (typeof cjs === "function") return cjs as T;
  return (cjs && typeof cjs === "object" ? { ...cjs, ...mod } : mod) as T;
}

// The parts of Playwright the capture uses. Functions passed to evaluate() run in the browser, so their
// arguments are typed loosely: this package compiles without the DOM types.
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Locator {
  evaluate<R>(fn: (el: any) => R): Promise<R>;
  screenshot(opts: { animations: "disabled" }): Promise<Buffer>;
}
export interface Page {
  goto(url: string, opts?: { waitUntil: "networkidle" | "load" }): Promise<unknown>;
  evaluate<R>(fn: string | ((arg: any) => R), arg?: unknown): Promise<R>;
  $$(selector: string): Promise<Locator[]>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  screenshot(opts: { path: string; type: "jpeg"; quality: number; clip: { x: number; y: number; width: number; height: number } }): Promise<Buffer>;
}
export interface Context {
  newPage(): Promise<Page>;
  close(): Promise<void>;
}
export interface Browser {
  newContext(opts: Record<string, unknown>): Promise<Context>;
  close(): Promise<void>;
}

const MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/** Headless Chrome: CHROME_PATH if set, else Google Chrome on macOS, else Playwright's own Chromium. */
export async function launch(root: string): Promise<Browser> {
  const pw = await fromSite<{ chromium: { launch(o: Record<string, unknown>): Promise<Browser> } }>(root, "@playwright/test");
  const executablePath = process.env.CHROME_PATH || (existsSync(MAC_CHROME) ? MAC_CHROME : undefined);
  try {
    return await pw.chromium.launch({ executablePath, headless: true });
  } catch (e) {
    throw new Error(`Chrome did not start (${(e as Error).message.split("\n")[0]}). Set CHROME_PATH, or run: npx playwright install chromium`);
  }
}

/** URL paths of the built pages whose HTML contains `marker`. */
export function pagesWith(dist: string, marker: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith(".html") && readFileSync(p, "utf8").includes(marker)) {
        const rel = relative(dist, p).split(sep).join("/").replace(/\.html$/, "");
        out.push(rel === "index" ? "/" : `/${rel.replace(/\/index$/, "")}`);
      }
    }
  };
  walk(dist);
  return out.sort();
}

/** The build's site manifest: in dist/ when the gates were skipped, else where the gates moved it. */
export function readManifest(root: string, dist: string): SiteManifest {
  for (const file of [join(dist, "site-manifest.json"), join(root, ".astro", "site-manifest.json")]) {
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as SiteManifest;
  }
  throw new Error("site-manifest.json not found after the build. The site needs src/pages/site-manifest.json.ts (see the kit README).");
}
