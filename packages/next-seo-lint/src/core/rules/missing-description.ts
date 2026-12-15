import { literal, metadataFixes, suggestedDescription } from "../fixes.js";
import { affected, indexablePages } from "../page.js";
import { plural } from "../text.js";
import type { Rule } from "../types.js";

export const missingDescription: Rule = {
  id: "missing-description",
  severity: "warning",
  title: "Page has no description",
  catches: 'A page without a <meta name="description">, or with an empty one.',
  why: "Google may show the description under your link; without one it always picks a piece of text from the page.",
  sources: [
    {
      label: "Google Search Central: Control your snippets in search results",
      url: "https://developers.google.com/search/docs/appearance/snippet",
    },
  ],
  scope: "page",
  check(site) {
    const pages = indexablePages(site).filter((page) => !page.descriptions.some(Boolean));
    if (pages.length === 0) return [];
    return [
      {
        message: pages.length === 1 ? "One page has no description." : `${plural(pages.length, "page")} have no description.`,
        pages: pages.map((page) => affected(page)),
        fixes: metadataFixes(
          pages,
          (page) => ({ description: literal(suggestedDescription(page)) }),
          pages[0]?.firstParagraph ? "The text is the page's first paragraph; adjust it so it describes the whole page." : undefined,
        ),
      },
    ];
  },
};
