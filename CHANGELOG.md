# Changelog

All notable changes to `aeo-site-kit`. The project follows semantic versioning. While the version is 0.x, a minor release may include breaking changes.

**How each version is written**
- "Added" and "Fixed" for changes that need nothing from a site.
- "Breaking" for anything a site must change.
- Numbered "Migration" steps, in order, that sites apply with `/upgrade-kit`.

A version with breaking changes always has migration steps.

## 0.3.0 (2026-12-10)

Dates on every page that has them. Pages with no Article node (glossary, answers, use cases, works with) can now say when they were published and last updated, as articles already do. Nothing breaks, so no site has to change.

### Added

- **`aeo-site-kit/graph`:** `webPage()` takes optional `published` and `modified` dates and writes `datePublished` and `dateModified` the way `article()` does: with no modified date, `dateModified` is `datePublished`. Article output is unchanged.

To date a site's other pages, pass `published` and `modified` to `g.webPage()` for entries that aren't articles. site-starter does this in `src/layouts/Article.astro`.

## 0.2.0 (2026-12-04)

The article template: the parts of a long article that readers skim and AI engines quote, taken from a guide that passed two content reviews. Everything is new and optional, so no site has to change.

### Added

- **`aeo-site-kit/schemas`:**
  - `articleFields` takes two optional fields: `keyTakeaways` (2 to 5 points of 20 to 220 characters) and `peopleAlsoAsk` (3 to 6 questions of 10 to 120 characters, each ending in "?");
  - `sourceItem`: `{ name, url, note? }`, where the note says what the source supports and when it was read.
- **`aeo-site-kit/graph`:** `imageObject()` for a figure served as an image, and an optional `image` on `article()` for the article's share card.
- **`aeo-site-kit/article`:** `faqId`, `peopleAlsoAskLinks`, `figureHash`, `figureIdsIn`, and the alt-text builders `stepPathAlt`, `compareAlt` and `tilesAlt`.
- **`aeo-site-kit/figures`** (inside Astro only): `figureRaster`, `figureImages` and `rasterMode`. They read the site's `src/assets/figures/`.
- **Components:**
  - `ShortAnswer.astro`: the first "people also ask" question, the answer and the key takeaways, in one box under the H1;
  - `PeopleAlsoAsk.astro`: the questions near the end, each linked to the FAQ or heading that answers it;
  - `Figure.astro`, with `StepPath.astro`, `Compare.astro` and `Tiles.astro`: numbered figures, drawn in HTML and served as PNGs, with every word kept as alt text and a hidden text copy;
  - `PullQuote.astro`, `Callout.astro` and `Screenshot.astro`.
- **`Faq.astro`:** an id on every question, and `layout="list"`, which shows every answer open. The default layout is unchanged.
- **The `site-images` command,** which needs `@playwright/test` and `sharp` in the site (now optional peer dependencies):
  - `site-images figures` captures each figure at 2x for desktop and phone into `src/assets/figures/`. It redraws only figures whose words changed; `--all` redraws every one.
  - `site-images og` draws a 1200 by 630 share card for every article at `public/og/<hub>/<slug>.jpg`, in the site's own colours and fonts.

### Breaking

None.

### Migration

None required. To use the article template in a site made from the starter, bring these over from the starter repo:

1. **Collections:** give guides `checkedOn` (optional) and `sources` (`sourceItem`), and add `keyTakeaways` and `peopleAlsoAsk` to the entry type in `src/lib/content.ts`.
2. **The entry route** (`src/pages/[hub]/[slug].astro`): pass `StepPath`, `Compare`, `Tiles`, `PullQuote`, `Callout`, `Screenshot` and the site's `Fact` to `<Content components={...} />`.
3. **The article layout:** render `ShortAnswer` under the H1, then `PeopleAlsoAsk`, `Faq layout="list"` and the sources with their notes after the body. Add an `imageObject()` for each of `figureImages(entry.body)`, and pass the share card to `Seo` (as `ogImage`, through the base layout) and to `article()` (as `image`).
4. **`package.json`:** add the scripts `"figures": "site-images figures"` and `"og": "site-images og"`.
5. **Rules and commands:** copy the guide template sections of `.claude/rules/` and `.claude/commands/new-article.md`. Then run `npm run figures`, `npm run og` and both builds.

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
