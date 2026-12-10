import { describe, expect, it } from "vitest";
import { z } from "astro/zod";
import { articleFields, sourceItem, withSignoff } from "../src/schemas.js";
import { createGraph, serialize } from "../src/graph.js";
import { defineRegistry } from "../src/registry.js";
import { llmsTxt, robotsTxt, sitemapXml } from "../src/endpoints.js";

const D = "A description long enough to pass the seventy character minimum for meta descriptions.";
const entry = { title: "A title", description: D, answer: "x".repeat(90), publishedAt: "2026-11-01" };

describe("schemas", () => {
  const schema = withSignoff(articleFields);
  it("rejects a published entry without a sign-off", () => {
    const r = schema.safeParse({ ...entry, draft: false });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(/Sign-off is required/);
  });
  it("accepts a draft without a sign-off, and a signed-off entry", () => {
    expect(schema.safeParse({ ...entry, draft: true }).success).toBe(true);
    expect(schema.safeParse({ ...entry, signoff: { by: "Approver", on: "2026-11-02" } }).success).toBe(true);
  });
  it("can turn sign-off off for profiles that do not need it", () => {
    expect(withSignoff(articleFields, false).safeParse(entry).success).toBe(true);
  });
  it("enforces SEO limits", () => {
    expect(articleFields.safeParse({ ...entry, draft: true, description: "short" }).success).toBe(false);
    expect(articleFields.safeParse({ ...entry, draft: true, seoTitle: "x".repeat(61) }).success).toBe(false);
  });
  it("takes 2 to 5 key takeaways and 3 to 6 people-also-ask questions", () => {
    const ok = { ...entry, draft: true, keyTakeaways: ["A first point that is long enough.", "A second point that is long enough."], peopleAlsoAsk: ["What is the first question?", "What is the second one?", "And a third question?"] };
    expect(articleFields.safeParse(ok).success).toBe(true);
    expect(articleFields.safeParse({ ...ok, keyTakeaways: ["Only one point, long enough."] }).success).toBe(false);
    expect(articleFields.safeParse({ ...ok, peopleAlsoAsk: ["Not a question at all here", "What is the second one?", "And a third question?"] }).success).toBe(false);
    expect(articleFields.safeParse({ ...ok, peopleAlsoAsk: ok.peopleAlsoAsk.slice(0, 2) }).success).toBe(false);
  });
  it("takes sources with an optional note", () => {
    expect(sourceItem.safeParse({ name: "Docs", url: "https://example.com/docs", note: "read 4 Dec 2026" }).success).toBe(true);
    expect(sourceItem.safeParse({ name: "Docs", url: "not a url" }).success).toBe(false);
  });
  it("extends cleanly", () => {
    const s = withSignoff(articleFields.extend({ group: z.enum(["a", "b"]) }));
    expect(s.safeParse({ ...entry, draft: true, group: "a" }).success).toBe(true);
  });
});

describe("graph", () => {
  const g = createGraph({ url: "https://example.com/", name: "Example", logo: "/logo.svg", lang: "en" });
  it("always starts with one Organization and one WebSite", () => {
    const out = g.graph(g.webPage({ path: "/x", name: "X", description: "d" }));
    expect(out["@graph"].map((n) => n["@type"])).toEqual(["Organization", "WebSite", "WebPage"]);
    expect(out["@graph"][0]!["@id"]).toBe("https://example.com/#organization");
  });
  it("builds clean page URLs", () => {
    expect(g.pageUrl("/")).toBe("https://example.com/");
    expect(g.pageUrl("/guides")).toBe("https://example.com/guides");
  });
  it("adds a share card to an article, and an ImageObject that belongs to it", () => {
    const a = g.article({ path: "/guides/x", headline: "X", description: "d", published: new Date("2026-11-01"), image: "/og/guides/x.jpg" });
    expect(a.image).toBe("https://example.com/og/guides/x.jpg");
    expect(g.article({ path: "/guides/x", headline: "X", description: "d", published: new Date("2026-11-01") })).not.toHaveProperty("image");
    const img = g.imageObject({ path: "/guides/x", id: "x-steps", url: "/_astro/x.webp", width: 1300, height: 800, caption: "c", description: "Figure 1: Steps." });
    expect(img).toMatchObject({ "@type": "ImageObject", "@id": "https://example.com/guides/x#x-steps", contentUrl: "https://example.com/_astro/x.webp", isPartOf: { "@id": "https://example.com/guides/x#article" } });
  });
  it("dates a WebPage as it dates an Article, and only when given a published date", () => {
    const published = new Date("2026-11-01");
    const modified = new Date("2026-11-20");
    const page = g.webPage({ path: "/glossary/x", name: "X", description: "d", published, modified });
    expect(page).toMatchObject({ datePublished: "2026-11-01T00:00:00.000Z", dateModified: "2026-11-20T00:00:00.000Z" });
    const a = g.article({ path: "/guides/x", headline: "X", description: "d", published, modified });
    expect([a.datePublished, a.dateModified]).toEqual([page.datePublished, page.dateModified]);
    expect(g.webPage({ path: "/glossary/x", name: "X", description: "d", published })).toMatchObject({ dateModified: "2026-11-01T00:00:00.000Z" });
    const plain = g.webPage({ path: "/x", name: "X", description: "d" });
    expect(plain).not.toHaveProperty("datePublished");
    expect(plain).not.toHaveProperty("dateModified");
  });
  it("escapes < when serializing", () => {
    expect(serialize({ a: "</script>" })).not.toContain("</script>");
  });
});

describe("registry", () => {
  const ok = { path: "/about", title: "About", description: D, h1: "About", nav: "footer" as const, status: "draft" as const };
  it("accepts a valid registry and builds nav", () => {
    const r = defineRegistry([ok, { ...ok, path: "/faq", status: "live", signoff: { by: "A", on: "2026-11-01" }, nav: "both" }]);
    expect(r.nav("footer", false).map((p) => p.path)).toEqual(["/faq"]);
    expect(r.nav("footer", true).map((p) => p.path)).toEqual(["/about", "/faq"]);
  });
  it("rejects a live page without a sign-off", () => {
    expect(() => defineRegistry([{ ...ok, status: "live" }])).toThrow(/without a sign-off/);
  });
  it("rejects unclean and duplicate paths, and bad descriptions", () => {
    expect(() => defineRegistry([{ ...ok, path: "/About/" }])).toThrow(/clean URL/);
    expect(() => defineRegistry([ok, ok])).toThrow(/twice/);
    expect(() => defineRegistry([{ ...ok, description: "short" }])).toThrow(/70 to 160/);
  });
  it("lets planned pages skip SEO fields", () => {
    expect(() => defineRegistry([{ ...ok, status: "planned", title: "", description: "", h1: "" }])).not.toThrow();
  });
});

describe("endpoints", () => {
  it("writes a sitemap and robots.txt", () => {
    expect(sitemapXml([{ loc: "https://example.com/a&b", lastmod: new Date("2026-11-01") }])).toContain("<loc>https://example.com/a&amp;b</loc><lastmod>2026-11-01</lastmod>");
    const robots = robotsTxt({ site: "https://example.com" });
    expect(robots).toContain("User-agent: GPTBot\nAllow: /");
    expect(robots).toContain("Sitemap: https://example.com/sitemap.xml");
    expect(robots).not.toContain("Disallow");
  });
  it("writes an llms.txt with an H1 and at least one link, even with no pages yet", () => {
    const out = llmsTxt({ name: "Example", description: "What it is.", home: { url: "https://example.com/" }, sections: [{ title: "Guides", items: [] }] });
    expect(out.startsWith("# Example\n")).toBe(true);
    expect(out).toMatch(/\[Example\]\(https:\/\/example\.com\/\)/);
    expect(out).not.toContain("## Guides");
  });
});
