#!/usr/bin/env node
import { captureFigures } from "./capture-figures.js";
import { drawShareCards } from "./share-cards.js";

const USAGE = `Usage, from the site's root:
  site-images figures [--all] [--dark]   PNGs for every figure with an id (src/assets/figures/)
  site-images og [--dark]                a share card for every article (public/og/<hub>/<slug>.jpg)

  --all    redraw every figure, not only those whose words changed (after a style change)
  --dark   capture with the dark colour scheme

Needs @playwright/test and sharp in the site, and Chrome: CHROME_PATH, Google Chrome on macOS,
or Playwright's Chromium (npx playwright install chromium).`;

const [command, ...rest] = process.argv.slice(2);
const flags = new Set(rest);
const unknown = rest.filter((f) => !["--all", "--dark"].includes(f));

if (!command || command === "--help" || command === "-h") {
  console.log(USAGE);
  process.exit(0);
}
if (!["figures", "og"].includes(command) || unknown.length) {
  console.error(`${unknown.length ? `Unknown option ${unknown.join(", ")}` : `Unknown command ${command}`}\n\n${USAGE}`);
  process.exit(1);
}
try {
  if (command === "figures") await captureFigures({ root: process.cwd(), all: flags.has("--all"), dark: flags.has("--dark") });
  else await drawShareCards({ root: process.cwd(), dark: flags.has("--dark") });
} catch (e) {
  console.error(`\nsite-images ${command}: ${(e as Error).message}`);
  process.exit(1);
}
