import type { PageData, SiteData } from "./types.js";

const LOOPBACK = /^(localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1?\]|.+\.localhost)$/i;

// Only hosts that a platform generates for a preview. A plain "my-site.vercel.app" can be the real
// production address, so it is not listed here.
const PREVIEW_HOSTS = [
  /-git-[a-z0-9-]+\.vercel\.app$/i,
  /-(?=[a-z0-9]*\d)[a-z0-9]{9}-[a-z0-9-]+\.vercel\.app$/i,
  /^[a-z0-9-]+--[a-z0-9-]+\.netlify\.app$/i,
  /^[0-9a-f]{8}\.[a-z0-9-]+\.pages\.dev$/i,
];

export function isLoopback(hostname: string): boolean {
  return LOOPBACK.test(hostname);
}

export function isPreviewHost(hostname: string): boolean {
  return PREVIEW_HOSTS.some((pattern) => pattern.test(hostname));
}

export function parseUrl(value: string, base?: string): URL | null {
  try {
    return new URL(value.trim(), base);
  } catch {
    return null;
  }
}

function bareHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

/** True when the URL points at the server that is being checked. */
export function isServedOrigin(url: URL, site: SiteData): boolean {
  const served = new URL(site.servedOrigin);
  if (url.host === served.host) return true;
  return isLoopback(url.hostname) && isLoopback(served.hostname) && url.port === served.port;
}

/** Path of a URL on this site, or null when it is on another host. */
export function sitePath(url: URL, site: SiteData): string | null {
  const own =
    isServedOrigin(url, site) || site.hosts.some((host) => bareHost(host) === bareHost(url.host));
  return own ? url.pathname + url.search : null;
}

export function pageUrl(page: PageData, site: SiteData): string {
  return new URL(page.path, site.productionOrigin ?? site.servedOrigin).href;
}

/** Same page, ignoring a trailing slash. */
export function normalizePath(path: string): string {
  const [pathname = "/", query] = path.split("?");
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return (trimmed || "/") + (query ? `?${query}` : "");
}

export function samePath(a: string, b: string): boolean {
  return normalizePath(a) === normalizePath(b);
}

/** Supports * (one segment) and ** (any depth). */
export function matchesGlob(path: string, glob: string): boolean {
  const pattern = glob.replace(/\/\*\*$|\*\*|\*|[.+?^${}()|[\]\\]/g, (token) => {
    if (token === "/**") return "(?:/.*)?";
    if (token === "**") return ".*";
    return token === "*" ? "[^/]*" : `\\${token}`;
  });
  return new RegExp(`^${pattern}$`).test(normalizePath(path.split("?")[0] ?? "/"));
}
