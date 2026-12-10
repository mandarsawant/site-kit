export type Node = Record<string, unknown>;

export interface GraphSite {
  url: string;
  name: string;
  alternateNames?: readonly string[];
  logo: string;
  description?: string;
  lang: string;
  email?: string;
  legalName?: string | null;
  sameAs?: readonly string[];
  founders?: readonly { id: string; name: string; sameAs?: readonly string[] }[];
}

/** Builders for one JSON-LD @graph per page. Organization and WebSite are always included. */
export function createGraph(site: GraphSite) {
  const base = site.url.replace(/\/$/, "");
  const abs = (path: string) => new URL(path, base + "/").href;
  const pageUrl = (path: string) => (path === "/" ? `${base}/` : `${base}${path}`);
  const ORG = `${base}/#organization`;
  const WEBSITE = `${base}/#website`;
  /** datePublished and dateModified, the same on every dated node: with no modified date, dateModified is datePublished. */
  const dates = (published: Date, modified?: Date) => ({
    datePublished: published.toISOString(),
    dateModified: (modified ?? published).toISOString(),
  });

  const organization = (): Node => ({
    "@type": "Organization",
    "@id": ORG,
    name: site.name,
    ...(site.alternateNames?.length ? { alternateName: [...site.alternateNames] } : {}),
    url: `${base}/`,
    logo: { "@type": "ImageObject", url: abs(site.logo) },
    ...(site.description ? { description: site.description } : {}),
    ...(site.email ? { email: site.email } : {}),
    ...(site.legalName ? { legalName: site.legalName } : {}),
    ...(site.sameAs?.length ? { sameAs: [...site.sameAs] } : {}),
    ...(site.founders?.length
      ? { founder: site.founders.map((f) => ({ "@type": "Person", "@id": `${base}/about#${f.id}`, name: f.name })) }
      : {}),
  });

  const website = (): Node => ({
    "@type": "WebSite",
    "@id": WEBSITE,
    url: `${base}/`,
    name: site.name,
    publisher: { "@id": ORG },
    inLanguage: site.lang,
  });

  const webPage = (p: {
    path: string; name: string; description: string; type?: string; crumbs?: boolean;
    /** For a page with no Article node to carry its dates: datePublished and dateModified, written as article() writes them. */
    published?: Date; modified?: Date;
  }): Node => ({
    "@type": p.type ?? "WebPage",
    "@id": `${pageUrl(p.path)}#webpage`,
    url: pageUrl(p.path),
    name: p.name,
    description: p.description,
    isPartOf: { "@id": WEBSITE },
    about: { "@id": ORG },
    inLanguage: site.lang,
    ...(p.crumbs ? { breadcrumb: { "@id": `${pageUrl(p.path)}#breadcrumb` } } : {}),
    ...(p.published ? dates(p.published, p.modified) : {}),
  });

  const breadcrumbs = (path: string, trail: { name: string; path: string }[]): Node => ({
    "@type": "BreadcrumbList",
    "@id": `${pageUrl(path)}#breadcrumb`,
    itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: pageUrl(t.path) })),
  });

  const article = (p: {
    path: string; headline: string; description: string; published: Date; modified?: Date;
    author?: { name: string; type: "Person" | "Organization"; url?: string };
    type?: "Article" | "BlogPosting";
    /** The article's share card (a path or URL). Search engines use it as the article's image. */
    image?: string;
  }): Node => ({
    "@type": p.type ?? "Article",
    "@id": `${pageUrl(p.path)}#article`,
    headline: p.headline,
    description: p.description,
    ...dates(p.published, p.modified),
    author: p.author
      ? { "@type": p.author.type, name: p.author.name, ...(p.author.url ? { url: p.author.url } : {}) }
      : { "@id": ORG },
    publisher: { "@id": ORG },
    mainEntityOfPage: { "@id": `${pageUrl(p.path)}#webpage` },
    ...(p.image ? { image: abs(p.image) } : {}),
    inLanguage: site.lang,
  });

  /** A figure served as an image (aeo-site-kit/figures): its caption, and every word it shows as `description`. */
  const imageObject = (p: {
    path: string; id: string; url: string; width: number; height: number; caption: string; description: string;
  }): Node => ({
    "@type": "ImageObject",
    "@id": `${pageUrl(p.path)}#${p.id}`,
    contentUrl: abs(p.url),
    url: abs(p.url),
    width: p.width,
    height: p.height,
    caption: p.caption,
    description: p.description,
    isPartOf: { "@id": `${pageUrl(p.path)}#article` },
  });

  const faqPage = (path: string, items: readonly { q: string; a: string }[]): Node => ({
    "@type": "FAQPage",
    "@id": `${pageUrl(path)}#faq`,
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  });

  const softwareApplication = (p: { category: string; os?: string; description?: string }): Node => ({
    "@type": "SoftwareApplication",
    "@id": `${base}/#software`,
    name: site.name,
    applicationCategory: p.category,
    operatingSystem: p.os ?? "Web",
    url: `${base}/`,
    publisher: { "@id": ORG },
    ...(p.description ? { description: p.description } : {}),
  });

  const itemList = (path: string, items: readonly { name: string; url: string }[]): Node => ({
    "@type": "ItemList",
    "@id": `${pageUrl(path)}#list`,
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: it.url })),
  });

  const definedTerm = (p: { path: string; term: string; description: string; setPath: string; setName: string }): Node => ({
    "@type": "DefinedTerm",
    "@id": `${pageUrl(p.path)}#term`,
    name: p.term,
    description: p.description,
    url: pageUrl(p.path),
    inDefinedTermSet: { "@type": "DefinedTermSet", "@id": `${pageUrl(p.setPath)}#set`, name: p.setName, url: pageUrl(p.setPath) },
  });

  const person = (p: { id: string; name: string; jobTitle?: string; sameAs?: readonly string[] }): Node => ({
    "@type": "Person",
    "@id": `${base}/about#${p.id}`,
    name: p.name,
    ...(p.jobTitle ? { jobTitle: p.jobTitle } : {}),
    ...(p.sameAs?.length ? { sameAs: [...p.sameAs] } : {}),
    worksFor: { "@id": ORG },
  });

  const graph = (...nodes: Node[]) => ({ "@context": "https://schema.org", "@graph": [organization(), website(), ...nodes] });

  return {
    ids: { organization: ORG, website: WEBSITE },
    pageUrl, organization, website, webPage, breadcrumbs, article, imageObject, faqPage, softwareApplication,
    itemList, definedTerm, person, graph,
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so content can never close the tag. */
export const serialize = (g: unknown) => JSON.stringify(g).replace(/</g, "\\u003c");
