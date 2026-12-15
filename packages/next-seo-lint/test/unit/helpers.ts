import { analyze } from "../../src/core/analyze.js";
import { extractPage } from "../../src/core/html.js";
import { parseRobots } from "../../src/core/robots.js";
import type { Finding, LintConfig, PageData, PageSource, RuleId, SiteData } from "../../src/core/types.js";

export const ORIGIN = "https://shop.example";
export const SERVED = "http://127.0.0.1:53000";

interface PageOptions extends Partial<Omit<PageData, "source">> {
  head?: string;
  body?: string;
  source?: Partial<PageSource> & { file: string };
}

/** A healthy page; `head` replaces the default metadata completely. */
export function page(path: string, { head, body, source, ...data }: PageOptions = {}): PageData {
  const name = path === "/" ? "Home" : path.slice(1);
  const metadata =
    head ??
    `<title>${name} | Shop</title><meta name="description" content="About ${name}">
     <link rel="canonical" href="${ORIGIN}${path}"><meta property="og:image" content="${ORIGIN}/og.png">`;
  return {
    ...extractPage(`<!doctype html><html><head>${metadata}</head><body>${body ?? `<h1>${name}</h1>`}</body></html>`, {
      path,
    }),
    ...(source && { source: { router: "app", clientComponent: false, metadata: "none", ...source } }),
    ...data,
  };
}

export function site(data: Partial<SiteData> & { sitemapPaths?: string[] } = {}): SiteData {
  const { sitemapPaths, ...rest } = data;
  return {
    scope: "site",
    servedOrigin: SERVED,
    productionOrigin: ORIGIN,
    hosts: ["shop.example"],
    homePath: "/",
    pages: [page("/")],
    probes: {},
    ...(sitemapPaths && { sitemap: sitemapPaths.map((path) => ({ url: ORIGIN + path, path })) }),
    ...rest,
  };
}

export function run(rule: RuleId, data: Parameters<typeof site>[0], config: LintConfig = {}): Finding[] {
  return analyze(site(data), config).filter((finding) => finding.rule === rule);
}

export const jsonLd = (data: unknown) =>
  `<script type="application/ld+json">${typeof data === "string" ? data : JSON.stringify(data)}</script>`;

export const robots = parseRobots;
