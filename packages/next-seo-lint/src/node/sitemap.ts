import { Parser } from "htmlparser2";

export interface SitemapFile {
  pages: string[];
  sitemaps: string[];
}

/** Reads <loc> values of a sitemap or a sitemap index. Image and video locations are left out. */
export function parseSitemap(xml: string): SitemapFile {
  const result: SitemapFile = { pages: [], sitemaps: [] };
  let parent = "";
  let text: string | null = null;
  const parser = new Parser(
    {
      onopentag(tag) {
        if (tag === "url" || tag === "sitemap") parent = tag;
        if (tag === "loc") text = "";
      },
      ontext(chunk) {
        if (text !== null) text += chunk;
      },
      onclosetag(tag) {
        if (tag !== "loc" || text === null) return;
        const value = text.trim();
        if (value) (parent === "sitemap" ? result.sitemaps : result.pages).push(value);
        text = null;
      },
    },
    { xmlMode: true, decodeEntities: true },
  );
  parser.write(xml);
  parser.end();
  return result;
}
