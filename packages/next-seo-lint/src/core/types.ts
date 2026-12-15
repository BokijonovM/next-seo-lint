export type Severity = "error" | "warning";

export type RuleId =
  | "noindex-conflict"
  | "robots-blocks-pages"
  | "bad-canonical"
  | "canonical-all-home"
  | "missing-title"
  | "invalid-jsonld"
  | "jsonld-required-fields"
  | "broken-sitemap-url"
  | "duplicate-title"
  | "missing-description"
  | "broken-og-image"
  | "ai-search-blocked";

/** What is known about the file that renders a page. */
export interface PageSource {
  file: string;
  router: "app" | "pages";
  /** The file starts with "use client", so it cannot export metadata. */
  clientComponent: boolean;
  metadata: "none" | "static" | "dynamic";
  /** For client components: the layout next to the page, where metadata has to go. */
  layout?: { file: string; exists: boolean };
}

export interface PageData {
  /** Path and query on the site, for example "/products/mug". */
  path: string;
  /** Next.js route, for example "/products/[slug]". */
  route?: string;
  source?: PageSource;
  /** The HTML was made by the Pages Router, which has no `metadata` export. */
  pagesRouter?: boolean;
  titles: string[];
  descriptions: string[];
  robotsMeta: { name: string; content: string }[];
  xRobotsTag: string[];
  /** Raw href values of rel="canonical", from the HTML and from the Link header. */
  canonicals: string[];
  ogImages: string[];
  jsonLd: string[];
  alternates: string[];
  links: string[];
  /** Target of a <meta http-equiv="refresh">, which Next.js uses for streamed redirects. */
  refresh?: string;
  heading?: string;
  firstParagraph?: string;
  /** Words of the main content, without navigation, header and footer. */
  words: string[];
}

/** The answer to a request for a URL that is not necessarily a checked page. */
export interface Probe {
  status: number;
  redirect?: string;
  noindex?: boolean;
}

export interface SitemapEntry {
  url: string;
  /** Path on this site, or null when the URL is on another host. */
  path: string | null;
}

export interface SiteData {
  /** "page" when only one page's HTML is known, as in the playground. */
  scope: "site" | "page";
  /** Where the pages were read from, for example "http://127.0.0.1:53012". */
  servedOrigin: string;
  /** The production origin when it is known, for example "https://example.com". */
  productionOrigin?: string;
  /** Hosts that belong to this site. */
  hosts: string[];
  homePath: string;
  pages: PageData[];
  robotsTxt?: string;
  robotsFile?: string;
  /** The root layout, and the code in it that sets a canonical for every page. */
  layout?: { file: string; canonicalCode?: string };
  sitemap?: SitemapEntry[];
  sitemapFile?: string;
  /** Keyed by path for this site's URLs and by full URL for other hosts. */
  probes: Record<string, Probe>;
}

export interface Fix {
  file?: string;
  language: "tsx" | "ts" | "jsx" | "js" | "diff" | "txt";
  code: string;
  note?: string;
}

export interface AffectedPage {
  path: string;
  route?: string;
  file?: string;
  detail?: string;
}

/** Metadata values for one page. Every value is source code, for example `"About us"`. */
export interface MetadataFields {
  title?: string;
  description?: string;
  canonical?: string;
  ogImage?: string;
  index?: boolean;
}

/**
 * Metadata that one file needs. It becomes a Fix after all rules have run, so problems in the same
 * file end up in one block instead of several `metadata` exports that cannot be combined.
 */
export interface MetadataRequest {
  pages: [PageData, ...PageData[]];
  fields: (page: PageData) => MetadataFields;
  note?: string;
}

/** What a rule returns. */
export interface RuleResult {
  /** What is wrong, in one plain sentence. */
  message: string;
  pages: AffectedPage[];
  fixes: (Fix | MetadataRequest)[];
  /** Set when a case is less certain than the rule's default. */
  severity?: Severity;
}

export interface Finding {
  message: string;
  pages: AffectedPage[];
  /** One fix per file that needs a change. */
  fixes: Fix[];
  rule: RuleId;
  severity: Severity;
  /** Why it matters, in one sentence. */
  why: string;
  docs: string;
  source: string;
}

export interface Source {
  label: string;
  url: string;
}

export interface Rule {
  id: RuleId;
  severity: Severity;
  title: string;
  /** What the rule catches, in one sentence. */
  catches: string;
  why: string;
  sources: [Source, ...Source[]];
  /** "page" rules work on one page's HTML; "site" rules need the whole site. */
  scope: "page" | "site";
  check: (site: SiteData) => RuleResult[];
}

export interface LintConfig {
  rules?: Partial<Record<RuleId, Severity | "off">>;
  ignorePaths?: string[];
}
