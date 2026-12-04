import { describe, expect, it } from "vitest";
import { runGates } from "../src/gates/index.js";
import { SITE, baseSite, writeSite } from "./helpers.js";

const run = (site: ReturnType<typeof writeSite>, extra = {}) => runGates(site.dist, { root: site.root, ...extra });
const gates = (r: ReturnType<typeof runGates>) => r.errors.map((e) => `${e.gate}:${e.path ?? ""}`);

describe("gates", () => {
  it("passes a clean site", () => {
    const r = run(writeSite(baseSite()));
    expect(r.errors).toEqual([]);
    expect(r.pages).toBe(4);
  });

  it("fails a missing canonical (meta)", () => {
    const pages = baseSite();
    pages[2]!.canonical = false;
    expect(gates(run(writeSite(pages)))).toContain("meta:/guides/hello");
  });

  it("fails a banned phrase (compliance) unless it is allowed", () => {
    const pages = baseSite();
    pages[2]!.body = "<p>Our stock tips beat the market.</p><a href=\"/guides\">Guides</a>";
    const site = writeSite(pages);
    expect(gates(run(site, { compliance: { banned: ["stock tips"] } }))).toContain("compliance:/guides/hello");
    const site2 = writeSite(pages);
    const allowed = run(site2, { compliance: { banned: ["stock tips"], allow: [{ path: "/guides/hello", phrase: "stock tips" }] } });
    expect(allowed.errors).toEqual([]);
  });

  it("fails a dead link, a trailing slash and a .html link (urls)", () => {
    const pages = baseSite();
    pages[2]!.body = `<a href="/guides/missing">x</a><a href="/guides/">y</a><a href="/guides.html">z</a>`;
    const r = run(writeSite(pages));
    const msgs = r.errors.filter((e) => e.gate === "urls").map((e) => e.message).join(" | ");
    expect(msgs).toMatch(/dead link/);
    expect(msgs).toMatch(/trailing slash/);
    expect(msgs).toMatch(/\.html/);
  });

  it("fails a draft in a production build (production)", () => {
    const site = writeSite(baseSite(), { manifestEdit: (m) => { m.pages[2]!.draft = true; } });
    expect(gates(run(site))).toContain("production:/guides/hello");
  });

  it("fails a second Organization and a missing Article (schema)", () => {
    const pages = baseSite();
    pages[2]!.nodes = pages[2]!.nodes!.filter((n) => n["@type"] !== "Article");
    pages[2]!.extraLd = `<script type="application/ld+json">{"@type":"Organization","name":"Again"}</script>`;
    const r = run(writeSite(pages));
    const msgs = r.errors.filter((e) => e.gate === "schema").map((e) => e.message).join(" | ");
    expect(msgs).toMatch(/2 JSON-LD blocks/);
    expect(msgs).toMatch(/missing Article/);
  });

  it("fails a page missing from the sitemap (sitemap)", () => {
    const site = writeSite(baseSite(), { sitemapPaths: ["/", "/guides"] });
    expect(gates(run(site))).toContain("sitemap:/guides/hello");
  });

  it("fails an em dash in source (style)", () => {
    const site = writeSite(baseSite(), { extraFiles: { "src/content/x.md": "Plain line.\nA dash \u2014 here." } });
    const r = run(site);
    expect(r.errors.some((e) => e.gate === "style" && /x\.md:2/.test(e.message))).toBe(true);
  });

  it("turns rising warnings into an error (baseline)", () => {
    const site = writeSite(baseSite(), {
      manifestEdit: (m) => { m.pages[2]!.dates = { checked: "2020-01-01" }; },
      extraFiles: { "quality/baseline.json": JSON.stringify({ freshness: 0 }) },
    });
    const r = run(site, { baselineFile: `${site.root}/quality/baseline.json` });
    expect(r.warnings.some((w) => w.gate === "freshness")).toBe(true);
    expect(gates(r)).toContain("baseline:");
  });

  it("keeps drafts out of the sitemap, even on previews", () => {
    const site = writeSite(baseSite(), { showDrafts: true, sitemapPaths: ["/", "/guides"], manifestEdit: (m) => { m.pages[2]!.draft = true; } });
    expect(run(site).errors.filter((e) => e.gate === "sitemap")).toEqual([]);
  });

  it("accepts an ImageObject that points at the page's Article (schema)", () => {
    const pages = baseSite();
    pages[2]!.nodes = [
      ...pages[2]!.nodes!,
      { "@type": "ImageObject", "@id": `${SITE}/guides/hello#hello-steps`, contentUrl: `${SITE}/og/default.png`, isPartOf: { "@id": `${SITE}/guides/hello#article` } },
    ];
    expect(run(writeSite(pages)).errors).toEqual([]);
  });

  it("accepts schema.org subtypes (BlogPosting for Article)", () => {
    const pages = baseSite();
    pages[2]!.nodes = pages[2]!.nodes!.map((n) => (n["@type"] === "Article" ? { ...n, "@type": "BlogPosting" } : n));
    expect(run(writeSite(pages)).errors).toEqual([]);
  });

  it("reports a missing manifest instead of crashing", () => {
    const site = writeSite(baseSite());
    run(site);
    const r = runGates(site.dist + "-nope", { root: site.root + "-nope" });
    expect(r.errors[0]?.gate).toBe("setup");
  });
});
