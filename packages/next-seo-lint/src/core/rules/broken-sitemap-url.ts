import { affected } from "../page.js";
import { groupBy } from "../text.js";
import type { Probe, Rule, RuleResult, SiteData, SitemapEntry } from "../types.js";
import { normalizePath, samePath } from "../url.js";

interface Broken {
  entry: SitemapEntry;
  path: string;
  probe: Probe;
  kind: "missing" | "server" | "redirect";
}

export const brokenSitemapUrl: Rule = {
  id: "broken-sitemap-url",
  severity: "error",
  title: "Sitemap lists pages that do not work",
  catches: "A sitemap URL that is missing (404), fails with a server error (5xx) or redirects.",
  why: "The sitemap tells Google which pages you want in its results, and a URL that fails or redirects cannot appear there.",
  sources: [
    {
      label: "Google Search Central: Build and submit a sitemap",
      url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap",
    },
    {
      label: "Search Console Help: Page indexing report",
      url: "https://support.google.com/webmasters/answer/7440203",
    },
  ],
  scope: "site",
  check(site) {
    const broken = (site.sitemap ?? []).flatMap((entry): Broken[] => {
      const probe = entry.path === null ? undefined : site.probes[normalizePath(entry.path)];
      const kind = probe && kindOf(probe, entry.path ?? "");
      return probe && kind && entry.path !== null ? [{ entry, path: entry.path, probe, kind }] : [];
    });
    return [...groupBy(broken, ({ kind }) => kind)].map(([, group]) => resultFor(group, site));
  },
};

function kindOf(probe: Probe, path: string): Broken["kind"] | null {
  if (probe.redirect !== undefined) return samePath(probe.redirect, path) && probe.redirect === path ? null : "redirect";
  if (probe.status === 404 || probe.status === 410) return "missing";
  return probe.status >= 500 ? "server" : null;
}

function resultFor(group: Broken[], site: SiteData): RuleResult {
  const one = group.length === 1;
  const subject = one ? "One sitemap URL" : `${group.length} sitemap URLs`;
  const kind = group[0]?.kind ?? "missing";
  const message = {
    missing: `${subject} ${one ? "does" : "do"} not exist (404).`,
    server: `${subject} ${one ? "fails" : "fail"} with a server error.`,
    redirect: `${subject} ${one ? "redirects" : "redirect"} to another address.`,
  }[kind];
  const file = site.sitemapFile;

  return {
    message,
    pages: group.map(({ path, probe }) => {
      const page = site.pages.find((item) => samePath(item.path, path));
      return {
        ...(page ? affected(page) : { path }),
        ...(file !== undefined && { file }),
        detail: probe.redirect !== undefined ? `${probe.status} → ${probe.redirect}` : `status ${probe.status}`,
      };
    }),
    fixes:
      kind === "server"
        ? [
            {
              language: "txt",
              code: group.map(({ path, probe }) => `${path} → ${probe.status}`).join("\n"),
              note: "Open these pages with `next start` and read the server log. If they need environment variables, such as a database URL, set them for this check too.",
            },
          ]
        : [
            {
              ...(file !== undefined && { file }),
              language: "diff",
              code: group
                .map(({ entry, probe }) => {
                  const target = probe.redirect && new URL(probe.redirect, entry.url).href;
                  return [`- ${entry.url}`, ...(target ? [`+ ${target}`] : [])].join("\n");
                })
                .join("\n"),
              note:
                kind === "missing"
                  ? "Remove these URLs from the sitemap, or bring the pages back. If the list comes from data, leave out entries that no longer have a page."
                  : "List the address that the redirect ends at, not the old one.",
            },
          ],
  };
}
