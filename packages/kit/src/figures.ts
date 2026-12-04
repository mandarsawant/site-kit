/// <reference types="astro/client" />
// Figures served as images. Runs inside Astro only (it uses astro:assets and Vite's import.meta.glob), so it is
// not exported from the package root.
//
// `site-images figures` builds the site with FIGURE_RASTER=1, so every figure draws as HTML, captures each one at
// 2x in a desktop window and at 390 px, and writes src/assets/figures/<id>.png, <id>-phone.png and figures.json.
// Every other build shows the images instead of the drawing:
// - as WebP with its width and height, the phone image on narrow screens;
// - with every word of the drawing kept on the page, as alt text and as a visually hidden copy;
// - with the caption as live text;
// - with an ImageObject in the page's JSON-LD (figureImages() feeds createGraph().imageObject()).
// figures.json keeps a hash of each figure's words. A production build fails when they no longer match.
import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";
import { figureHash, figureIdsIn, type FigureRecord } from "./article.js";

// Paths that start with "/" are read from the site's root, not from this package.
const pngs = import.meta.glob<{ default: ImageMetadata }>("/src/assets/figures/*.png", { eager: true });
const recordFiles = import.meta.glob<Record<string, FigureRecord>>("/src/assets/figures/figures.json", {
  eager: true,
  import: "default",
});
const records: Record<string, FigureRecord> = Object.values(recordFiles)[0] ?? {};

const png = (name: string) => pngs[`/src/assets/figures/${name}.png`]?.default;

/** The PNGs are captured at 2x, so they display at half their pixel size. */
const DENSITY = 2;

/** True in the build `site-images figures` runs: every figure draws as HTML so it can be captured. */
export const rasterMode = () => process.env.FIGURE_RASTER === "1";

async function webp(src: ImageMetadata) {
  const img = await getImage({ src, format: "webp", quality: 88 });
  return {
    src: img.src,
    width: Math.round(src.width / DENSITY),
    height: Math.round(src.height / DENSITY),
    pxWidth: src.width,
    pxHeight: src.height,
  };
}

/**
 * The desktop and phone images for a figure, or null when it should draw as HTML: in the capture build, and
 * before its PNGs exist. When the figure's words no longer match its PNG, a production build fails; dev warns.
 */
export async function figureRaster(id: string, alt: string) {
  if (rasterMode()) return null;
  const record = records[id];
  const desktop = png(id);
  const phone = png(`${id}-phone`);
  if (!record || !desktop || !phone) return null;
  if (record.hash !== figureHash(alt)) {
    const message = `Figure "${id}" has changed since its PNG was made. Run: npm run figures`;
    if (import.meta.env.PROD) throw new Error(message);
    console.warn(message);
    return null;
  }
  const [d, p] = await Promise.all([webp(desktop), webp(phone)]);
  return { desktop: d, phone: p, record };
}

/** Each figure in an entry's body that has a PNG, ready for createGraph().imageObject(). */
export async function figureImages(body: string) {
  if (rasterMode()) return [];
  const out: { id: string; url: string; width: number; height: number; caption: string; description: string }[] = [];
  for (const id of figureIdsIn(body)) {
    const record = records[id];
    const desktop = png(id);
    if (!record || !desktop) continue;
    const image = await webp(desktop);
    out.push({ id, url: image.src, width: image.pxWidth, height: image.pxHeight, caption: record.caption, description: record.alt });
  }
  return out;
}
