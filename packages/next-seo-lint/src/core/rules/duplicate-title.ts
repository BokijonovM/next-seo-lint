import { literal, metadataFixes, suggestedTitle } from "../fixes.js";
import { affected, canonicalElsewhere, indexablePages } from "../page.js";
import { groupBy, plural } from "../text.js";
import type { PageData, Rule, SiteData } from "../types.js";
import { pageUrl, parseUrl, samePath, sitePath } from "../url.js";

export const duplicateTitle: Rule = {
  id: "duplicate-title",
  severity: "warning",
  title: "Several pages share one title",
  catches: "Different pages that have exactly the same <title>.",
  why: "People cannot tell these pages apart in search results, and Google asks for a distinct title on every page.",
  sources: [
    {
      label: "Google Search Central: Influencing title links",
      url: "https://developers.google.com/search/docs/appearance/title-link",
    },
  ],
  scope: "site",
  check(site) {
    const pages = indexablePages(site).filter(
      (page) => page.titles.some(Boolean) && canonicalElsewhere(page, site) === null,
    );
    return [...groupBy(pages, titleOf)].flatMap(([title, group]) => {
      const distinct = withoutTranslations(group, site);
      if (distinct.length < 2) return [];
      const headings = groupBy(distinct, (page) => page.heading ?? "");
      // A heading helps only when it belongs to one page and differs from the title they share now.
      const isOwn = ({ heading }: PageData) => Boolean(heading) && heading !== title && headings.get(heading ?? "")?.length === 1;
      return [
        {
          message: `${plural(distinct.length, "page")} have the same title: "${title}".`,
          pages: distinct.map((page) => affected(page)),
          fixes: metadataFixes(
            distinct,
            (page) => ({ title: literal(isOwn(page) ? suggestedTitle(page) : `TODO: a title that only ${page.path} has`) }),
            distinct.every(isOwn)
              ? "The titles are taken from each page's main heading."
              : "Pages marked TODO have no heading of their own to use, so name what makes each one different.",
          ),
        },
      ];
    });
  },
};

const titleOf = (page: PageData) => page.titles.find(Boolean) ?? "";

/** Translations of one page, linked with hreflang, may share a title; only one of them counts. */
function withoutTranslations(pages: PageData[], site: SiteData): PageData[] {
  const kept: PageData[] = [];
  for (const page of pages) {
    const translations = page.alternates.flatMap((href) => {
      const url = parseUrl(href, pageUrl(page, site));
      const path = url && sitePath(url, site);
      return path === null ? [] : [path];
    });
    if (!kept.some((other) => translations.some((path) => samePath(path, other.path)))) kept.push(page);
  }
  return kept;
}
