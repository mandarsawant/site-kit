# aeo-site-kit

The shared engine for Astro marketing sites built to rank in search and to be quoted by AI engines (ChatGPT, Gemini, Perplexity, Claude, Google AI Overviews).

It gives every site the same, current versions of:

- **Head tags.** One component writes title, description, canonical, robots, Open Graph, Twitter, verification, RSS link, structured data and analytics.
- **Structured data.** One JSON-LD `@graph` per page, with a single Organization and stable `@id`s.
- **Content schemas.** Zod schema helpers that enforce SEO limits, an answer-first opening, FAQs and sign-off before anything goes live.
- **A route registry.** It refuses to build a live page without a sign-off, or a page without its title, description and H1.
- **Generators** for the sitemap, robots.txt (AI crawlers allowed), llms.txt and a site manifest.
- **Gates.** Checks on the built HTML that fail the build on broken links, missing canonicals, invalid structured data, banned phrases, drafts in production and oversized pages.
- **The article template.** A short-answer box, "People also ask", FAQs, a pull quote and callouts, plus numbered figures drawn in HTML and served as images, and the `site-images` command that makes the images and each article's share card.

The site keeps everything that belongs to the brand: layouts, styles, content, facts, config. The fastest way to start is the `site-starter` template, which is already wired to this package.

## Requirements

- Astro 7 (peer dependency `astro` ^7).
- Node 22.23.4 or newer (Astro 7's minimum). Node 24 is recommended.

## Install

```sh
npm install aeo-site-kit --save-exact
```

## Quick start

**1. Turn on the gates** in `astro.config.mjs`. `siteKit()` needs no options:

```js
import { defineConfig } from "astro/config";
import siteKit from "aeo-site-kit/integration";

export default defineConfig({
  site: "https://example.com",
  trailingSlash: "never",
  build: { format: "file" },
  compressHTML: true,
  integrations: [siteKit()],
});
```

After every `astro build`, the integration runs the gates on `dist/` and fails the build on any error. It reads its settings from the project root (see "Gates").

**2. Build content schemas** from the helpers:

```ts
// src/collections/guides.ts
import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { articleFields, withSignoff } from "aeo-site-kit/schemas";

export const guides = defineCollection({
  loader: glob({ base: "./src/content/guides", pattern: "**/*.{md,mdx}" }),
  schema: withSignoff(articleFields.extend({ author: reference("authors") }), true),
});
```

**3. Register every `.astro` page:**

```ts
// src/data/pages.ts
import { defineRegistry } from "aeo-site-kit/registry";

export const registry = defineRegistry(
  [
    {
      path: "/",
      kind: "home",
      title: "Example · What we do",
      description: "A 70 to 160 character description of the page, used as the meta description.",
      h1: "What we do",
      nav: "none",
      status: "live",
      signoff: { by: "Approver", on: "2026-11-25" },
    },
  ],
  { requireSignoff: true },
);
```

**4. Render the head** with the `Seo` component in the site's base layout. Pass it the page fields, the page's graph, and the analytics and verification IDs from your environment variables:

```astro
---
import Seo from "aeo-site-kit/components/Seo.astro";
---
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <Seo
    site={{ url: "https://example.com", name: "Example", ogLocale: "en_US", defaultOgImage: "/og/default.png" }}
    title={title}
    description={description}
    path={path}
    graph={graph}
    noindex={noindex}
    drafts={showDrafts}
    rss={{ title: "Example", href: "/rss.xml" }}
    analytics={{ ga4: ga4Id }}
    verification={{ google: googleToken, bing: bingToken }}
  />
</head>
```

**5. Add the endpoints** as thin files in `src/pages/`: `sitemap.xml.ts`, `robots.txt.ts`, `llms.txt.ts` and `site-manifest.json.ts`. Each calls the matching generator.

## API

### `aeo-site-kit/schemas`

| Export | What it is |
|---|---|
| `seoFields` | `title` (up to 70 characters, the H1), `seoTitle` (up to 60, optional, the `<title>`), `description` (70 to 160) |
| `articleFields` | The shared article fields: `seoFields` plus `answer` (80 to 320 characters, the answer-first lead), `keyTakeaways` (optional, 2 to 5 points of 20 to 220 characters), `peopleAlsoAsk` (optional, 3 to 6 questions of 10 to 120 characters, each ending in "?"), `publishedAt`, `updatedAt`, `faqs` (up to 8), `draft`, `signoff` |
| `faqItem` | `{ q, a }`, where `q` ends in "?" |
| `sourceItem` | `{ name, url, note? }`: a page a fact comes from. The note says what it supports and when it was read |
| `signoff` | `{ by, on }` |
| `withSignoff(schema, required)` | Adds the rule "a sign-off is required before `draft: false`" when `required` is true |

### `aeo-site-kit/graph`

- **`createGraph(site)`** takes the site's identity (domain, name, logo and the facts you have) and returns these builders:
  - `organization`, `website`, `webPage` (with optional `published` and `modified` dates, for a page with no Article node to carry them), `breadcrumbs`;
  - `article` (with an optional `image`, the article's share card), `imageObject` (a figure served as an image, part of the page's Article), `faqPage`, `softwareApplication`, `itemList`, `definedTerm`;
  - `aboutPage`, `person`;
  - `graph(...nodes)`.
- **`graph()`** always puts Organization and WebSite first, so every page carries exactly one of each.
- **`serialize(graph)`** turns a graph into JSON for a `<script type="application/ld+json">` tag, escaping `<` so content can never close the tag early.

### `aeo-site-kit/registry`

`defineRegistry(pages, { requireSignoff })` checks the registry when it is imported, which fails the build on a bad entry:

- a `live` page needs a `signoff` when `requireSignoff` is true;
- every page that gets built needs `title`, `description` and `h1`.

It returns:

| Member | What it does |
|---|---|
| `pages` | All entries |
| `page(path)` | The entry for a path. Throws if the path is missing |
| `isPublic(page, showDrafts)` | Whether the page should be built: `live`, or `draft` when drafts are shown |
| `nav(place, showDrafts)` | The entries for the header or the footer |

Page entry fields:
- `path`, `title`, `description`, `h1`, `kind`;
- `nav` (`header`, `footer`, `both` or `none`);
- `status` (`planned`, `draft` or `live`);
- optional `signoff` and `noindex`.

### `aeo-site-kit/content`

| Export | What it does |
|---|---|
| `isPublished(entry, showDrafts)` | True for published entries, and for drafts when drafts are shown |
| `byNewest` | A sort comparator, newest first |
| `entryDate(entry)` | The date that counts for an entry: updated, otherwise published |

### `aeo-site-kit/article`

Plain helpers for the article template. The components use them, and so can a site's own code.

| Export | What it does |
|---|---|
| `faqId(q)` | The id `Faq.astro` gives a question: "faq-" and the question's slug |
| `peopleAlsoAskLinks(questions, faqs, headings, shortAnswerId?)` | Each question with a link to its answer: the FAQ with the same words, else the `##` heading with the same words. The first question links to the short-answer box when nothing else matches |
| `figureHash(alt)` | A 12-character hash of a figure's words: what its PNG was made from |
| `figureIdsIn(body)` | The figure ids in an entry's body (each figure takes `id` as its first prop) |
| `stepPathAlt`, `compareAlt`, `tilesAlt` | Every word a figure shows, as sentences: its alt text and hidden text copy |

### `aeo-site-kit/figures`

Runs inside Astro only (it uses `astro:assets` and Vite's `import.meta.glob`), so it is not exported from the package root. It reads the site's `src/assets/figures/`, which `site-images figures` writes.

| Export | What it does |
|---|---|
| `figureRaster(id, alt)` | A figure's desktop and phone images as WebP, or `null` when it should draw as HTML (no PNGs yet, or the capture build). When a figure's words no longer match its PNG, a production build fails |
| `figureImages(body)` | Each figure in an entry's body that has a PNG, ready for `imageObject()` |
| `rasterMode()` | True in the capture build |

### `aeo-site-kit/endpoints`

| Export | What it does |
|---|---|
| `sitemapXml(rows)` | A sitemap from `{ loc, lastmod? }` rows |
| `robotsTxt({ site, aiCrawlers })` | A robots.txt that allows everything, names each AI crawler, and points to the sitemap |
| `AI_CRAWLERS` | The current list of AI crawler user agents |
| `llmsTxt({ name, description, home, notes?, sections })` | An llms.txt in plain Markdown: an H1, the one-line description, the home page under "Start here" (so the file always has a link, which Lighthouse's llms.txt audit requires), then sections of links with one-line summaries |
| `manifestJson(manifest)` | The site manifest the gates read (see below) |

### Components

| Component | What it renders |
|---|---|
| `aeo-site-kit/components/Seo.astro` | Every head tag (see "Quick start", step 4) |
| `Breadcrumbs.astro` | A breadcrumb trail |
| `Faq.astro` | FAQs as `details` and `summary`, with no JavaScript |
| `Toc.astro` | A table of contents from a page's headings |
| `DraftBanner.astro` | A visible banner on drafts (only seen on previews) |
| `ShortAnswer.astro` | The short-answer box under an article's H1: the first `peopleAlsoAsk` question, the `answer` and the key takeaways |
| `PeopleAlsoAsk.astro` | The questions near the end of an article, each linked to its answer on the page |
| `Figure.astro` | A numbered figure with a title and a caption. Shows its PNGs when they exist, with every word kept as alt text and a visually hidden copy; draws as HTML before that |
| `StepPath.astro` | A figure: numbered steps, with an optional result |
| `Compare.astro` | A figure: two things side by side |
| `Tiles.astro` | A figure: a small grid of tiles |
| `PullQuote.astro` | One line that states the article's main point, set large |
| `Callout.astro` | A note or a warning set apart from the text |
| `Screenshot.astro` | A real screen, served as WebP, with a caption |

`Faq.astro` gives every question an id (`faqId()`), so other links can point at its answer. Its `layout` is `"details"` (each answer folded under its question, the default) or `"list"` (every answer open, as the article template uses it).

**What `Seo.astro` writes:**
- title and description;
- the canonical URL (left out on `noindex` pages);
- robots and icons;
- Open Graph and Twitter tags;
- Search Console and Bing verification metas;
- the RSS link;
- the page's single JSON-LD graph;
- Google Analytics 4, with an `ai_referral` event when the visit comes from an AI engine.

**`Seo.astro` props**

| Prop | Type | What it does |
|---|---|---|
| `site` | `{ url, name, ogLocale?, favicon?, favicon32?, appleTouchIcon?, defaultOgImage, twitterSite? }` | The site's identity, icons, default social card and Twitter handle |
| `title` | string | The `<title>` |
| `description` | string | The meta description |
| `path` | string | The page path; the canonical and `og:url` are built from it |
| `graph` | object | The page's JSON-LD graph from `createGraph()` |
| `noindex` | boolean, optional | `noindex, nofollow`, and no canonical |
| `drafts` | boolean, optional | True on builds that show drafts; every page is marked noindex |
| `ogType` | `"website"` or `"article"`, optional | The Open Graph type |
| `ogImage` | string, optional | This page's social card, instead of the default |
| `rss` | `{ title, href }`, optional | The RSS `alternate` link |
| `analytics` | `{ ga4? }`, optional | Google Analytics 4, plus the `ai_referral` event. Nothing renders without an ID |
| `verification` | `{ google?, bing? }`, optional | Search Console and Bing verification metas |

The components carry minimal, neutral styles that read the site's tokens when they exist (`--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--accent`, `--warning`, `--radius`, `--font-sans`, `--font-display`), with fallbacks. Restyle them through your own CSS, or wrap them in your own component.

**Using the article components in `.mdx`.** Pass them to the entry's `<Content />`, so entries use them without imports:

```astro
<Content components={{ StepPath, Compare, Tiles, PullQuote, Callout, Screenshot }} />
```

A figure in an entry, with its `id` first:

```mdx
<StepPath
  id="setup-steps"
  n={1}
  title="Setting it up"
  steps={[{ label: "Open settings" }, { label: "Paste the address", note: "The field is called URL" }]}
  outcome="Connected"
  caption="From the product's setup page, read 4 Dec 2026."
/>
```

## Figures and share cards: `site-images`

Two commands, run from the site's root after a content change. Commit what they write. They need `@playwright/test` and `sharp` installed in the site, and Chrome (`CHROME_PATH`, Google Chrome on macOS, or Playwright's Chromium).

| Command | What it does |
|---|---|
| `site-images figures` | Builds the site with drafts and every figure drawn as HTML, then captures each figure with an `id` at 2x in a 1280 px window and in a 390 px phone window. Writes `src/assets/figures/<id>.png`, `<id>-phone.png` and `figures.json` (the hash the build checks, plus the number, title, caption and words that go into the ImageObject). It redraws only figures whose words changed, warns about any PNG over 200 KB, and deletes PNGs whose figure is gone. `--all` redraws every figure, for example after a style change |
| `site-images og` | Builds the site with drafts, then draws a 1200 by 630 share card for every article (`kind: "article"` in the site manifest) at `public/og/<hub>/<slug>.jpg`. The card is drawn inside the article's own page, so it takes the site's colours and fonts. It shows the brand (`og:site_name`), the hub's name, the H1 and the site's address, and no date, because shared cards are cached. It deletes cards whose article is gone |

Both take `--dark` to capture with the dark colour scheme. Run the site's build afterwards: `dist/` still holds the capture build.

**In the article layout**, pass the card to `Seo` as `ogImage` and to `article()` as `image` when `public/og/<hub>/<slug>.jpg` exists, and add `figureImages(entry.body)` to the page's graph as `imageObject()` nodes.

## Gates

**When they run**
- **After every `astro build`,** through `siteKit()`. Skip them while debugging with `SKIP_GATES=1` (never in CI).
- **On an existing build:** `npx site-gates dist`.
- **From code:** `runGates(distDir, options)` from `aeo-site-kit/gates`.

**What they read**
- **The site manifest.** The site's `src/pages/site-manifest.json.ts` endpoint generates `dist/site-manifest.json` during the build: one entry per built page with its expected title, description, H1, kind and flags. The gates delete it after reading it, so it is never deployed.
- **Config files** in the project root (or the current folder for the CLI):

| File | What it holds |
|---|---|
| `quality/gates.json` | `ignorePaths`, `budgets`, `freshnessDays`, `requiredSchema` (node types per page kind), `style` (`{ "emDash": true, "dirs": ["src"] }`) |
| `src/config/compliance.json` | `active` (the profile in use) and `profiles`. Each profile has `summary`, `requireSignoff`, `disclaimerRequired`, banned phrases and warning words |
| `compliance/allow.json` | Reviewed exceptions to the banned-phrase check: path, phrase, reason, approver, date |
| `quality/baseline.json` | The warning count each gate may not exceed |

**The gates**

| Gate | Checks | Severity |
|---|---|---|
| `urls` | Built pages match the manifest, and every live registry page was built; clean slugs; no trailing-slash, `.html`, dead or redirected internal links; every URL segment has a page; redirect targets exist | error |
| `meta` | One H1; title and description present, within limits and matching the manifest; self-referencing canonical (none on `noindex` pages); `og:url` equals the canonical; the `og:image` file exists; `lang` is set | error |
| `schema` | One JSON-LD block that parses; exactly one Organization; a WebSite node; no dangling `@id` references; the node types `requiredSchema` lists for each page kind | error |
| `sitemap` | Every indexable page is in the sitemap; no draft or `noindex` page is; every sitemap URL exists | error |
| `compliance` | The active profile's banned phrases (minus allowed exceptions); placeholder text in production; the disclaimer link where the profile requires it | error |
| `compliance-words` | The active profile's warning words | warning |
| `style` | No em dashes in the folders `style.dirs` lists (default `src`) | error |
| `freshness` | Pages whose checked-on date is older than `freshnessDays` | warning |
| `budgets` | First-party JavaScript, CSS, HTML and image sizes per page | error |
| `production` | No drafts in a production build | error |

**The warning ratchet.** A build fails when any gate's warning count rises above its number in `quality/baseline.json`. Lower the baseline when warnings are fixed.

## Versioning

- **Semantic versioning.** While the version is 0.x, a minor release may include breaking changes. Pin the exact version and read the changelog before upgrading.
- **[CHANGELOG.md](https://github.com/mandarsawant/site-kit/blob/main/CHANGELOG.md)** is also shipped inside the package. Every version lists:
  - Added, Fixed and Breaking items;
  - numbered Migration steps.
  Sites made from the starter apply them with their `/upgrade-kit` command.
- **Astro majors** are adopted in a kit release that says how to move.

## License

MIT
