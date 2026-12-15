import { metadataCanonical, metadataFixes } from "../fixes.js";
import { affected, canonicalElsewhere, indexablePages, isHome } from "../page.js";
import { plural } from "../text.js";
import type { PageData, Rule } from "../types.js";
import { samePath } from "../url.js";

/** Pages that share this much of their words are treated as the same page. */
const SAME_PAGE = 0.8;

export const canonicalAllHome: Rule = {
  id: "canonical-all-home",
  severity: "error",
  title: "Different pages all name the homepage as canonical",
  catches: "Two or more pages with their own content that all use the homepage as their canonical URL.",
  why: "This tells Google that those pages are copies of the homepage, so it may show the homepage instead of them.",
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
  scope: "site",
  check(site) {
    const home = site.pages.find((page) => isHome(page, site));
    if (!home) return [];
    const pages = indexablePages(site).filter((page) => {
      if (isHome(page, site)) return false;
      const target = canonicalElsewhere(page, site);
      return target !== null && samePath(target, site.homePath) && similarity(page, home) < SAME_PAGE;
    });
    if (pages.length < 2) return [];
    const code = site.layout?.canonicalCode;
    return [
      {
        message: `${plural(pages.length, "different page")} say that the homepage is the original version of them.`,
        pages: pages.map((page) => affected(page, `canonical: ${page.canonicals[0] ?? ""}`)),
        fixes: [
          ...(code === undefined || site.layout === undefined
            ? []
            : [
                {
                  file: site.layout.file,
                  language: "diff" as const,
                  code: code.replace(/^/gm, "- "),
                  note: "Every page without its own canonical inherits this line. Remove it from the layout and put it in the metadata of the homepage.",
                },
              ]),
          ...metadataFixes(
            pages,
            (page) => ({ canonical: metadataCanonical(page) }),
            code === undefined
              ? "Also look in the root layout: a canonical that is set there is inherited by every page."
              : undefined,
          ),
        ],
      },
    ];
  },
};

/** Share of distinct words that two pages have in common, from 0 to 1. */
function similarity(a: PageData, b: PageData): number {
  const first = new Set(a.words);
  const second = new Set(b.words);
  const all = new Set([...first, ...second]);
  if (all.size === 0) return 1;
  return [...first].filter((word) => second.has(word)).length / all.size;
}
