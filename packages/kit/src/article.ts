import { createHash } from "node:crypto";

// Helpers for the article template: the short-answer box, "People also ask", FAQ anchors and figures.
// Plain functions with no Astro imports, so they run anywhere (the components, the site-images CLI, tests).

const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");

/** Lowercase words joined by hyphens, at most 60 characters. Letters outside a to z are dropped. */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

/** The id of an FAQ question, as Faq.astro writes it: "faq-" and the question's slug. */
export const faqId = (q: string) => `faq-${slugify(q) || sha1(q).slice(0, 8)}`;

/** Two phrasings count as the same question when only case, apostrophes and punctuation differ. */
const loose = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export interface HeadingRef {
  depth: number;
  slug: string;
  text: string;
}

/**
 * "People also ask": each question with a link to its answer on the page. The FAQ with the same words
 * comes first, then the `##` heading with the same words. The first question, which the short-answer box
 * answers, links to `shortAnswerId` when nothing else matches. Any other question with no match gets no link.
 */
export function peopleAlsoAskLinks(
  questions: readonly string[],
  faqs: readonly { q: string }[] = [],
  headings: readonly HeadingRef[] = [],
  shortAnswerId?: string,
): { q: string; href?: string }[] {
  return questions.map((q, i) => {
    const faq = faqs.find((f) => loose(f.q) === loose(q));
    if (faq) return { q, href: `#${faqId(faq.q)}` };
    const heading = headings.find((h) => h.depth === 2 && loose(h.text) === loose(q));
    if (heading) return { q, href: `#${heading.slug}` };
    return i === 0 && shortAnswerId ? { q, href: `#${shortAnswerId}` } : { q };
  });
}

/** A short hash of a figure's words: what its PNG was made from. The build compares it with figures.json. */
export const figureHash = (alt: string) => sha1(alt).slice(0, 12);

/** Figure ids used in an entry's body. The figure components take `id` as their first prop. */
export const figureIdsIn = (body: string) =>
  [...body.matchAll(/<[A-Z][A-Za-z]+\s+id="([a-z0-9-]+)"/g)].map((m) => m[1] as string);

// Every word a figure shows, as plain sentences: its alt text, its hidden text copy and its hash input.
const end = (s: string) => (/[.?!:"”]$/.test(s) ? s : `${s}.`);
const head = (n: number, title: string) => `Figure ${n}: ${end(title)}`;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}.`;

export interface Step {
  label: string;
  note?: string;
}
export interface Side {
  title: string;
  note?: string;
  items: string[];
}
export interface Tile {
  title: string;
  text: string;
}

export const stepPathAlt = (p: { n: number; title: string; steps: readonly Step[]; outcome?: string }) =>
  [
    head(p.n, p.title),
    count(p.steps.length, "step"),
    ...p.steps.map((s, i) => `${i + 1}. ${end(s.label)}${s.note ? ` ${end(s.note)}` : ""}`),
    ...(p.outcome ? [`Result: ${end(p.outcome)}`] : []),
  ].join(" ");

export const compareAlt = (p: { n: number; title: string; left: Side; right: Side }) => {
  const side = (s: Side) => [`${s.title}${s.note ? ` (${s.note})` : ""}:`, ...s.items.map(end)].join(" ");
  return [head(p.n, p.title), "Two columns.", side(p.left), side(p.right)].join(" ");
};

export const tilesAlt = (p: { n: number; title: string; tiles: readonly Tile[] }) =>
  [head(p.n, p.title), count(p.tiles.length, "tile"), ...p.tiles.map((t) => `${t.title}: ${end(t.text)}`)].join(" ");

/** One figure's entry in src/assets/figures/figures.json, written by `site-images figures`. */
export interface FigureRecord {
  /** figureHash() of the words the PNG shows. */
  hash: string;
  n: number;
  title: string;
  caption: string;
  alt: string;
  /** The page the figure is on. */
  page: string;
}
