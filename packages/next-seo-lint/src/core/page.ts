import type { AffectedPage, PageData, SiteData } from "./types.js";
import { isServedOrigin, pageUrl, parseUrl, samePath, sitePath } from "./url.js";

// Directives that carry a value after a colon, so "max-snippet: 20" is not read as a user agent.
const VALUED = /^(unavailable_after|max-snippet|max-image-preview|max-video-preview)$/;

/** True when an X-Robots-Tag header tells Google not to index the page. */
export function headerNoindex(header: string): boolean {
  let agent = "";
  for (const part of header.toLowerCase().split(",")) {
    const match = /^\s*([a-z0-9_-]+)\s*:\s*(.*)$/.exec(part);
    let directive = part.trim();
    if (match?.[1] && !VALUED.test(match[1])) {
      agent = match[1];
      directive = (match[2] ?? "").trim();
    }
    if ((agent === "" || agent === "googlebot") && (directive === "noindex" || directive === "none")) return true;
  }
  return false;
}

export function metaNoindex(page: PageData): boolean {
  return page.robotsMeta.some(({ content }) =>
    content
      .toLowerCase()
      .split(/[\s,]+/)
      .some((directive) => directive === "noindex" || directive === "none"),
  );
}

export function isNoindex(page: PageData): boolean {
  return metaNoindex(page) || page.xRobotsTag.some(headerNoindex);
}

/** The canonical as an absolute URL, when the page names exactly one that can be parsed. */
export function canonicalUrl(page: PageData, site: SiteData): URL | null {
  const [href] = page.canonicals;
  return href?.trim() ? parseUrl(href, pageUrl(page, site)) : null;
}

/** Path the canonical points at on this site, if it is another page. */
export function canonicalElsewhere(page: PageData, site: SiteData): string | null {
  const url = canonicalUrl(page, site);
  if (!url) return null;
  const path = sitePath(url, site);
  if (path === null) return isServedOrigin(url, site) ? null : url.href;
  return samePath(path, page.path) ? null : path;
}

/** Pages Google can index: rules about search results only make sense for these. */
export function indexablePages(site: SiteData): PageData[] {
  return site.pages.filter((page) => !isNoindex(page));
}

export function affected(page: PageData, detail?: string): AffectedPage {
  return {
    path: page.path,
    ...(page.route !== undefined && { route: page.route }),
    ...(page.source && { file: page.source.file }),
    ...(detail !== undefined && { detail }),
  };
}

export function isHome(page: PageData, site: SiteData): boolean {
  return samePath(page.path, site.homePath);
}
