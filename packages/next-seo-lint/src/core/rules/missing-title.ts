import { literal, metadataFixes, suggestedTitle } from "../fixes.js";
import { affected, indexablePages } from "../page.js";
import { plural } from "../text.js";
import type { Rule } from "../types.js";

export const missingTitle: Rule = {
  id: "missing-title",
  severity: "error",
  title: "Page has no title",
  catches: "A page without a <title>, or with an empty one.",
  why: "The title is usually the headline people see in Google and in the browser tab; without one, Google has to make one up.",
  sources: [
    {
      label: "Google Search Central: Influencing title links",
      url: "https://developers.google.com/search/docs/appearance/title-link",
    },
  ],
  scope: "page",
  check(site) {
    const pages = indexablePages(site).filter((page) => !page.titles.some(Boolean));
    if (pages.length === 0) return [];
    return [
      {
        message: pages.length === 1 ? "One page has no title." : `${plural(pages.length, "page")} have no title.`,
        pages: pages.map((page) => affected(page)),
        fixes: metadataFixes(
          pages,
          (page) => ({ title: literal(suggestedTitle(page)) }),
          pages[0]?.heading ? "The title is taken from the page's main heading." : undefined,
        ),
      },
    ];
  },
};
