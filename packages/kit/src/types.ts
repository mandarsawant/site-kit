export type Nav = "header" | "footer" | "both" | "none";
export type Status = "planned" | "draft" | "live";
export type Signoff = { by: string; on: string | Date };

/** What kind of page a URL is. Gates use it to decide which structured data the page needs. */
export type PageKind =
  | "home" | "page" | "about" | "faq" | "legal" | "hub" | "article" | "glossary"
  | "answer" | "use-case" | "integration" | "404" | (string & {});

/** One entry in the route registry: every page that is an .astro file. */
export interface PageEntry {
  path: string;
  title: string;
  description: string;
  h1: string;
  kind?: PageKind;
  nav: Nav;
  status: Status;
  signoff?: Signoff;
  noindex?: boolean;
}

/** One built page, as the site describes it to the gates (dist/site-manifest.json). */
export interface ManifestPage {
  path: string;
  kind: PageKind;
  title: string;
  description: string;
  h1: string;
  noindex: boolean;
  draft: boolean;
  collection?: string;
  dates?: { published?: string; updated?: string; checked?: string; reviewed?: string };
}

export interface SiteManifest {
  site: string;
  showDrafts: boolean;
  generatedAt: string;
  disclaimerPath?: string;
  pages: ManifestPage[];
}

export interface ComplianceOptions {
  banned?: string[];
  warnWords?: string[];
  placeholders?: string[];
  allow?: { path: string; phrase: string; reason?: string; approvedBy?: string; date?: string }[];
}

export interface GateOptions {
  /** Project root; relative paths below resolve from here. */
  root?: string;
  manifestFile?: string;
  keepManifest?: boolean;
  /** Path prefixes served as-is from public/ that the gates skip, for example "/brand/". */
  ignorePaths?: string[];
  /** Extra required JSON-LD types per page kind (merged over the defaults). */
  requiredSchema?: Record<string, string[]>;
  compliance?: ComplianceOptions;
  budgets?: { jsKb?: number; cssKb?: number; htmlKb?: number; imageKb?: number; exempt?: string[] };
  freshnessDays?: number;
  style?: { emDash?: boolean; dirs?: string[] };
  baselineFile?: string;
}

export interface GateIssue {
  gate: string;
  level: "error" | "warning";
  path?: string;
  message: string;
}

export interface GateReport {
  pages: number;
  errors: GateIssue[];
  warnings: GateIssue[];
  warningCounts: Record<string, number>;
}
