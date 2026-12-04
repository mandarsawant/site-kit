// `site-images figures`: makes the PNGs that aeo-site-kit/figures serves for each figure with an id.
//
// 1. Builds the site with FIGURE_RASTER=1 and SHOW_DRAFTS=true, so every figure, drafts included, draws as HTML.
// 2. Serves dist/ and captures each [data-figure-shot] at 2x: in a 1280 px window and in a 390 px phone window.
// 3. Writes src/assets/figures/<id>.png and <id>-phone.png for each figure whose words changed (or every figure,
//    with --all), warns about any PNG over 200 KB, deletes PNGs whose figure is gone, and writes figures.json:
//    the hash the build checks, plus the number, title, caption and words that go into the page's JSON-LD.
// Afterwards, run the site's build: dist/ still holds the drawing build.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { figureHash, type FigureRecord } from "../article.js";
import { build, fromSite, launch, pagesWith, serve } from "./lib.js";

const MAX_BYTES = 200 * 1024;
const VIEWS = [
  { name: "desktop", viewport: { width: 1280, height: 900 }, suffix: "" },
  { name: "phone", viewport: { width: 390, height: 844 }, suffix: "-phone" },
] as const;

/** A figure's PNG is captured again when its words changed, when the file is missing, or with --all. */
export const needsCapture = (old: FigureRecord | undefined, hash: string, fileExists: boolean, all: boolean) =>
  all || !fileExists || old?.hash !== hash;

/** PNG files whose figure id is no longer on any page. */
export const orphanPngs = (files: readonly string[], records: Record<string, unknown>) =>
  files.filter((f) => f.endsWith(".png") && !records[f.replace(/(-phone)?\.png$/, "")]);

type Sharp = (input: Buffer) => { png(o: Record<string, unknown>): { toBuffer(): Promise<Buffer> } };

export async function captureFigures(opts: { root: string; all?: boolean; dark?: boolean }) {
  const { root, all = false, dark = false } = opts;
  const out = join(root, "src/assets/figures");
  const recordsFile = join(out, "figures.json");
  const old: Record<string, FigureRecord> = existsSync(recordsFile) ? JSON.parse(readFileSync(recordsFile, "utf8")) : {};
  const sharp = await fromSite<Sharp>(root, "sharp");

  build(root, { FIGURE_RASTER: "1", SHOW_DRAFTS: "true" });
  const dist = join(root, "dist");
  const pages = pagesWith(dist, "data-figure-shot");
  if (!pages.length) throw new Error("No page has a figure with an id, so there is nothing to capture.");

  mkdirSync(out, { recursive: true });
  const records: Record<string, FigureRecord> = {};
  let written = 0;
  let kept = 0;
  const { server, origin } = await serve(dist);
  const chrome = await launch(root);
  try {
    for (const view of VIEWS) {
      const context = await chrome.newContext({
        viewport: view.viewport,
        deviceScaleFactor: 2,
        reducedMotion: "reduce",
        colorScheme: dark ? "dark" : "light",
      });
      const page = await context.newPage();
      for (const path of pages) {
        await page.goto(origin + path, { waitUntil: "networkidle" });
        await page.evaluate("document.fonts.ready");
        for (const el of await page.$$("[data-figure-shot]")) {
          const f = await el.evaluate((n) => ({
            id: String(n.dataset.figureShot),
            n: Number(n.dataset.figureN),
            title: String(n.dataset.figureTitle ?? ""),
            caption: String(n.dataset.figureCaption ?? ""),
            alt: String(n.dataset.figureAlt ?? ""),
          }));
          if (!f.alt) throw new Error(`${path}: figure "${f.id}" has no alt text`);
          const seen = records[f.id];
          if (seen && seen.page !== path) throw new Error(`Figure id "${f.id}" is used on ${seen.page} and ${path}. Ids must be unique.`);
          const record: FigureRecord = { hash: figureHash(f.alt), n: f.n, title: f.title, caption: f.caption, alt: f.alt, page: path };
          records[f.id] = record;
          const name = `${f.id}${view.suffix}.png`;
          const file = join(out, name);
          if (!needsCapture(old[f.id], record.hash, existsSync(file), all)) {
            kept++;
            continue;
          }
          const shot = await el.screenshot({ animations: "disabled" });
          const png = await sharp(shot).png({ palette: true, quality: 92, effort: 10, compressionLevel: 9 }).toBuffer();
          writeFileSync(file, png);
          written++;
          console.log(`${view.name.padEnd(7)} ${name.padEnd(44)} ${Math.round(png.length / 1024)} KB`);
          if (png.length > MAX_BYTES) console.warn(`  ${name} is over the 200 KB image budget. Shorten the figure or split it.`);
        }
      }
      await context.close();
    }
  } finally {
    await chrome.close();
    server.close();
  }

  for (const file of orphanPngs(readdirSync(out), records)) {
    rmSync(join(out, file));
    console.log(`removed ${file}: no figure has this id any more`);
  }
  const sorted = Object.fromEntries(Object.keys(records).sort().map((k) => [k, records[k]]));
  writeFileSync(recordsFile, `${JSON.stringify(sorted, null, 2)}\n`);
  const count = Object.keys(records).length;
  const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  console.log(`\n${plural(count, "figure")} on ${plural(pages.length, "page")}: ${plural(written, "PNG")} written, ${kept} unchanged. Now run: npm run build`);
}
