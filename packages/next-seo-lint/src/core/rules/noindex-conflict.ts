import { metadataFixes } from "../fixes.js";
import { affected, isHome, isNoindex, metaNoindex } from "../page.js";
import { plural } from "../text.js";
import type { PageData, Rule, RuleResult, SiteData } from "../types.js";
import { samePath } from "../url.js";

const NOTE =
  "If the page should stay out of Google, keep noindex and remove the page from your sitemap instead.\nIf your code sets noindex outside production only, run this check with your production environment variables.";

export const noindexConflict: Rule = {
  id: "noindex-conflict",
  severity: "error",
  title: "Page is hidden from Google by noindex",
  catches: "A page that is in your sitemap but tells Google not to index it, or a homepage with noindex.",
  why: "Google drops a page with noindex from its results completely, even when your sitemap asks for it to be indexed.",
  sources: [
    {
      label: "Google Search Central: Block Search indexing with noindex",
      url: "https://developers.google.com/search/docs/crawling-indexing/block-indexing",
    },
    {
      label: "Google Search Central: Robots meta tag and X-Robots-Tag",
      url: "https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag",
    },
  ],
  scope: "page",
  check(site) {
    const hidden = site.pages.filter(isNoindex);
    const home = hidden.filter((page) => isHome(page, site));
    const listed = hidden.filter(
      (page) => !isHome(page, site) && site.sitemap?.some(({ path }) => path !== null && samePath(path, page.path)),
    );
    return [
      ...(home.length > 0 ? [result(home, site, "The homepage tells Google not to index it.")] : []),
      ...(listed.length > 0
        ? [
            result(
              listed,
              site,
              listed.length === 1
                ? "One page in your sitemap tells Google not to index it."
                : `${plural(listed.length, "page")} in your sitemap tell Google not to index them.`,
            ),
          ]
        : []),
    ];
  },
};

function result(pages: PageData[], site: SiteData, message: string): RuleResult {
  const inMeta = pages.filter(metaNoindex);
  const inHeader = pages.filter((page) => !metaNoindex(page));
  return {
    message,
    pages: pages.map((page) =>
      affected(page, metaNoindex(page) ? "noindex in the robots meta tag" : `X-Robots-Tag: ${page.xRobotsTag.join(", ")}`),
    ),
    fixes: [
      ...metadataFixes(inMeta, () => ({ index: true }), `Replace the robots setting that has index: false.\n${NOTE}`),
      ...(inHeader.length > 0
        ? [
            {
              language: "diff" as const,
              code: `- { key: "X-Robots-Tag", value: ${JSON.stringify(inHeader[0]?.xRobotsTag[0] ?? "noindex")} }`,
              note: `The header is set outside the page: look in headers() in next.config, in your proxy or middleware file, and in your hosting settings.\n${NOTE}`,
            },
          ]
        : []),
    ],
  };
}
