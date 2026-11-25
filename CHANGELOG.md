# Changelog

All notable changes to `aeo-site-kit`. The project follows semantic versioning. While the version is 0.x, a minor release may include breaking changes.

**How each version is written**
- "Added" and "Fixed" for changes that need nothing from a site.
- "Breaking" for anything a site must change.
- Numbered "Migration" steps, in order, that sites apply with `/upgrade-kit`.

A version with breaking changes always has migration steps.

## 0.1.0 (2026-11-25)

First release.

### Added

- **`aeo-site-kit/schemas`:**
  - `seoFields`, `articleFields`, `faqItem`, `signoff`;
  - `withSignoff(schema, required)`, which requires a sign-off before `draft: false`.
- **`aeo-site-kit/graph`:**
  - `createGraph(site)`, with builders for Organization, WebSite, WebPage, BreadcrumbList, Article, FAQPage, SoftwareApplication, ItemList, DefinedTerm, AboutPage and Person;
  - `graph()`, which always puts one Organization and one WebSite first;
  - `serialize()`, which escapes `<`.
- **`aeo-site-kit/registry`:** `defineRegistry(pages, { requireSignoff })`, which checks pages at import time and gives `page()`, `isPublic()` and `nav()`.
- **`aeo-site-kit/content`:** `isPublished`, `byNewest`, `entryDate`.
- **`aeo-site-kit/endpoints`:** `sitemapXml`, `robotsTxt`, `AI_CRAWLERS`, `llmsTxt`, `manifestJson`.
- **`aeo-site-kit/integration`:** `siteKit()`, which runs the gates after every build. `SKIP_GATES=1` skips them while debugging.
- **`aeo-site-kit/gates`** and the `site-gates` CLI. The gates:
  - `urls`, `meta`, `schema`, `sitemap`, `compliance`, `compliance-words`;
  - `style`, `freshness`, `budgets`, `production`.
  They read `quality/gates.json`, `src/config/compliance.json`, `compliance/allow.json` and `quality/baseline.json`.
- **Components:** `Seo.astro`, `Breadcrumbs.astro`, `Faq.astro`, `Toc.astro`, `DraftBanner.astro`.

### Migration

None. This is the first release.
