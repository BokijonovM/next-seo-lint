import { blockedForGoogle, robotsFix } from "../robots-fix.js";
import { groupBy, plural } from "../text.js";
import type { AffectedPage, Rule } from "../types.js";
import { normalizePath } from "../url.js";

export const robotsBlocksPages: Rule = {
  id: "robots-blocks-pages",
  severity: "error",
  title: "robots.txt blocks Google from your pages",
  catches: "A robots.txt rule that stops Googlebot from reading the homepage or a page in your sitemap.",
  why: "Google cannot read a blocked page, so it can only show the bare address in results, without a description, or leave it out.",
  sources: [
    {
      label: "Google: How Google interprets the robots.txt specification",
      url: "https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec",
    },
    {
      label: "Google Search Central: Introduction to robots.txt",
      url: "https://developers.google.com/search/docs/crawling-indexing/robots/intro",
    },
  ],
  scope: "site",
  check(site) {
    const blocked = blockedForGoogle(site);
    return [...groupBy(blocked, ({ agent, rule }) => `${agent} ${rule.path}`).values()].map((group) => {
      const home = group.some(({ path }) => path === normalizePath(site.homePath));
      const others = group.length - (home ? 1 : 0);
      const what = [...(home ? ["your homepage"] : []), ...(others > 0 ? [`${plural(others, "page")} in your sitemap`] : [])];
      return {
        message: `robots.txt stops Google from reading ${what.join(" and ")} with "Disallow: ${group[0]?.rule.path ?? ""}".`,
        pages: group.map(({ path }): AffectedPage => {
          const page = site.pages.find((item) => normalizePath(item.path) === path);
          return {
            path,
            ...(page?.route !== undefined && { route: page.route }),
            ...(site.robotsFile !== undefined && { file: site.robotsFile }),
          };
        }),
        fixes: [
          robotsFix(
            site,
            blocked,
            "To hide a page from Google, allow it here and give the page noindex.\nIf your code blocks crawlers outside production only, run this check with your production environment variables.",
          ),
        ],
      };
    });
  },
};
