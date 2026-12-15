import { bySourceFile, metadataCanonical, metadataFixes } from "../fixes.js";
import { affected, canonicalElsewhere, indexablePages, isNoindex } from "../page.js";
import { groupBy, plural, unique } from "../text.js";
import type { PageData, Rule, RuleResult, Severity, SiteData } from "../types.js";
import { isLoopback, isPreviewHost, isServedOrigin, normalizePath, pageUrl, parseUrl, samePath, sitePath } from "../url.js";

interface Problem {
  key: string;
  severity: Severity;
  /** Completes "The canonical of 3 pages …". */
  text: string;
}

export const badCanonical: Rule = {
  id: "bad-canonical",
  severity: "error",
  title: "Canonical URL points to the wrong place",
  catches:
    "Several canonicals on one page, or a canonical that points to localhost, a preview address, or a page that is missing, redirected or hidden by noindex.",
  why: "The canonical tells Google which address to show in results, so a wrong one can replace your page or make Google ignore the hint.",
  sources: [
    {
      label: "Google Search Central: 5 common mistakes with rel=canonical",
      url: "https://developers.google.com/search/blog/2013/04/5-common-mistakes-with-relcanonical",
    },
    {
      label: "Google Search Central: Specify a canonical URL",
      url: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
    },
  ],
  scope: "page",
  check(site) {
    const found = indexablePages(site).flatMap((page) => {
      const problem = problemOf(page, site);
      return problem ? [{ page, problem }] : [];
    });
    return [...groupBy(found, ({ problem }) => problem.key).values()].flatMap((group) => {
      const problem = group[0]?.problem;
      if (!problem) return [];
      const pages = group.map(({ page }) => page);
      const subject = pages.length === 1 ? "One page" : plural(pages.length, "page");
      return [
        {
          message: `${subject} ${pages.length === 1 ? "has" : "have"} ${problem.text}.`,
          severity: problem.severity,
          pages: pages.map((page) => affected(page, `canonical: ${unique(page.canonicals).join(", ")}`)),
          fixes: fixesFor(pages, problem.key, site),
        },
      ];
    });
  },
};

function fixesFor(pages: PageData[], key: string, site: SiteData): RuleResult["fixes"] {
  const wrongHost = key === "localhost" || key === "preview";
  if (wrongHost && bySourceFile(pages).length > 1) {
    // Several files with the same wrong host get it from one place.
    return [
      {
        ...(site.layout && { file: site.layout.file }),
        language: "ts",
        code: `metadataBase: new URL(${JSON.stringify(site.productionOrigin ?? "https://your-domain.com")}),`,
        note: "These pages get the wrong address from one place: metadataBase in the root layout, or a constant or environment variable with your site's URL.\nIf it is an environment variable, set it before `next build`, also in CI.",
      },
    ];
  }
  return metadataFixes(
    pages,
    (page) => ({ canonical: metadataCanonical(page) }),
    wrongHost
      ? "If the domain comes from an environment variable, set it before `next build`, also in CI."
      : key.startsWith("several")
        ? "Keep one canonical: look for a second one in a layout, a <Head> tag, an SEO component or a Link header."
        : undefined,
  );
}

function problemOf(page: PageData, site: SiteData): Problem | null {
  const urls = page.canonicals.map((href) => parseUrl(href, pageUrl(page, site))?.href ?? href);
  if (unique(urls.map((url) => url.replace(/\/$/, ""))).length > 1) {
    return { key: "several", severity: "error", text: "more than one canonical URL, so Google ignores them all" };
  }
  if (urls.length > 1) {
    return { key: "several-same", severity: "warning", text: "the same canonical tag more than once" };
  }

  const url = parseUrl(urls[0] ?? "");
  if (!url) return null;
  // The app builds this URL from the address it is requested at, which is right in production.
  const own = isServedOrigin(url, site);
  if (!own && isLoopback(url.hostname)) {
    return { key: "localhost", severity: "error", text: "a canonical URL that points to localhost" };
  }
  if (!own && isPreviewHost(url.hostname)) {
    return { key: "preview", severity: "error", text: `a canonical URL that points to a preview address (${url.host})` };
  }

  const path = sitePath(url, site);
  if (path === null) return null;
  const probe = site.probes[normalizePath(path)];
  if (probe && (probe.status === 404 || probe.status === 410)) {
    return { key: "404", severity: "error", text: "a canonical URL that does not exist (404)" };
  }
  if (probe?.redirect !== undefined && !samePath(path, probe.redirect)) {
    const permanent = probe.status === 301 || probe.status === 308;
    return permanent
      ? { key: "redirect", severity: "error", text: "a canonical URL that redirects to another address" }
      : { key: "redirect-temporary", severity: "warning", text: "a canonical URL that redirects temporarily" };
  }
  const elsewhere = canonicalElsewhere(page, site);
  if (elsewhere !== null) {
    const target = site.pages.find((item) => samePath(item.path, path));
    if (target ? isNoindex(target) : probe?.noindex) {
      return { key: "noindex", severity: "error", text: "a canonical URL that is hidden from Google by noindex" };
    }
  }
  return null;
}
