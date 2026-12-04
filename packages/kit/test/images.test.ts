import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { SiteManifest } from "../src/types.js";
import { needsCapture, orphanPngs } from "../src/images/capture-figures.js";
import { fileFor, pagesWith } from "../src/images/lib.js";
import { orphanCards, shareCardJobs } from "../src/images/share-cards.js";

const page = (path: string, kind: string, h1 = "H1") => ({ path, kind, title: h1, description: "d", h1, noindex: false, draft: false });
const manifest: SiteManifest = {
  site: "https://example.com",
  showDrafts: true,
  generatedAt: "2026-12-04T00:00:00.000Z",
  pages: [page("/", "home"), page("/guides", "hub", "Guides"), page("/guides/hello", "article"), page("/glossary/term", "glossary"), page("/best/tools", "article")],
};

describe("site-images og", () => {
  it("draws one card per article, named after its hub", () => {
    expect(shareCardJobs(manifest)).toEqual([
      { path: "/guides/hello", file: "og/guides/hello.jpg", kind: "Guides", foot: "example.com/guides" },
      { path: "/best/tools", file: "og/best/tools.jpg", kind: "best", foot: "example.com/best" },
    ]);
  });
  it("finds cards whose article is gone, and leaves other files alone", () => {
    const pub = mkdtempSync(join(tmpdir(), "kit-og-"));
    mkdirSync(join(pub, "og/guides"), { recursive: true });
    for (const f of ["og/guides/hello.jpg", "og/guides/old.jpg", "og/guides/notes.txt", "og/default.png"]) writeFileSync(join(pub, f), "x");
    expect(orphanCards(pub, manifest, shareCardJobs(manifest))).toEqual(["og/guides/old.jpg"]);
  });
});

describe("site-images figures", () => {
  const record = { hash: "abc", n: 1, title: "t", caption: "c", alt: "a", page: "/guides/hello" };
  it("captures a figure again only when its words changed or its file is missing", () => {
    expect(needsCapture(record, "abc", true, false)).toBe(false);
    expect(needsCapture(record, "def", true, false)).toBe(true);
    expect(needsCapture(record, "abc", false, false)).toBe(true);
    expect(needsCapture(undefined, "abc", true, false)).toBe(true);
    expect(needsCapture(record, "abc", true, true)).toBe(true);
  });
  it("removes PNGs whose figure is gone, desktop and phone", () => {
    expect(orphanPngs(["a.png", "a-phone.png", "b.png", "b-phone.png", "figures.json"], { a: record })).toEqual(["b.png", "b-phone.png"]);
  });
});

describe("serving dist/", () => {
  const dist = mkdtempSync(join(tmpdir(), "kit-dist-"));
  mkdirSync(join(dist, "guides"), { recursive: true });
  writeFileSync(join(dist, "index.html"), "<p>home</p>");
  writeFileSync(join(dist, "guides.html"), "<p>hub</p>");
  writeFileSync(join(dist, "guides/hello.html"), '<div data-figure-shot="x"></div>');
  it("maps clean URLs to files the way Netlify does, and never outside dist", () => {
    expect(fileFor(dist, "/")).toBe(join(dist, "index.html"));
    expect(fileFor(dist, "/guides")).toBe(join(dist, "guides.html"));
    expect(fileFor(dist, "/guides/hello")).toBe(join(dist, "guides/hello.html"));
    expect(fileFor(dist, "/../../etc/passwd")).toBeUndefined();
  });
  it("lists the pages that hold a marker", () => {
    expect(pagesWith(dist, "data-figure-shot")).toEqual(["/guides/hello"]);
  });
});
