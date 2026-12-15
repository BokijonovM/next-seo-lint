import { extractPage } from "../core/html.js";
import { isNoindex } from "../core/page.js";
import { parseRobots } from "../core/robots.js";
import type { PageData, PageSource, Probe, SiteData, SitemapEntry } from "../core/types.js";
import { isLoopback, isPreviewHost, normalizePath, parseUrl, sitePath } from "../core/url.js";
import { messageOf } from "./errors.js";
import { type Answer, PLAIN_AGENT, type Reader, request } from "./readers.js";
import { parseSitemap } from "./sitemap.js";

const MAX_SITEMAPS = 50;
// Links to files and endpoints are not pages. Sitemap URLs are always requested.
const NOT_A_PAGE = /\.(?!html?$)[a-z0-9]{2,5}$|^\/(?:_next|api)(?:\/|$)/i;

export interface CrawlOptions {
  reader: Reader;
  servedOrigin: string;
  homePath: string;
  /** Folder of the app, where sitemap.xml is looked for when robots.txt does not name one. */
  basePath: string;
  seeds: string[];
  maxPages: number;
  concurrency: number;
  /** Images on other hosts are only requested when checking a site that is already online. */
  requestOtherHosts: boolean;
  routeOf?: (path: string) => string | undefined;
  sourceOf?: (route: string) => PageSource | undefined;
  robotsFile?: string | undefined;
  sitemapFile?: string | undefined;
  layout?: SiteData["layout"] | undefined;
}

export interface Skipped {
  reason: string;
  paths: string[];
}

export interface CrawlResult {
  site: SiteData;
  skipped: Skipped[];
  notes: string[];
}

export async function crawl(options: CrawlOptions): Promise<CrawlResult> {
  const { reader, servedOrigin, homePath, maxPages } = options;
  const notes = new Set<string>();
  const skipped = new Map<string, string[]>();
  const skip = (path: string, reason: string) => {
    const paths = skipped.get(reason);
    if (paths) paths.push(path);
    else skipped.set(reason, [path]);
  };

  const read = async (path: string): Promise<Answer | string | null> => {
    try {
      return await reader.get(path);
    } catch (error) {
      return error instanceof Error && error.name === "TimeoutError" ? "no answer within 30 seconds" : messageOf(error);
    }
  };

  const robotsAnswer = await read("/robots.txt");
  const robotsTxt =
    robotsAnswer && typeof robotsAnswer === "object" && robotsAnswer.status === 200 && !isHtml(robotsAnswer)
      ? robotsAnswer.body
      : undefined;
  const named = robotsTxt === undefined ? [] : parseRobots(robotsTxt).sitemaps;
  const sitemapUrls = await readSitemaps(named.length > 0 ? named : [`${options.basePath}/sitemap.xml`]);

  const site: SiteData = {
    scope: "site",
    servedOrigin,
    hosts: [],
    homePath,
    pages: [],
    probes: {},
    ...(robotsTxt !== undefined && { robotsTxt }),
    ...(options.robotsFile !== undefined && { robotsFile: options.robotsFile }),
    ...(options.sitemapFile !== undefined && { sitemapFile: options.sitemapFile }),
    ...(options.layout && { layout: options.layout }),
  };

  // The homepage goes first: its canonical can name the production domain.
  const home = await read(homePath);
  const origin = productionOrigin(sitemapUrls ?? [], home, named, options);
  if (origin) {
    site.productionOrigin = origin;
    site.hosts.push(new URL(origin).host);
  }
  if (sitemapUrls) {
    site.sitemap = sitemapUrls.flatMap((value): SitemapEntry[] => {
      const url = parseUrl(value);
      return url ? [{ url: value, path: sitePath(url, site) }] : [];
    });
  }

  const inSitemap = new Set((site.sitemap ?? []).flatMap(({ path }) => (path === null ? [] : [normalizePath(path)])));
  const queued = new Set<string>();
  const queue: string[] = [];
  const enqueue = (value: string) => {
    const url = parseUrl(value, servedOrigin);
    if (!url) return;
    const path = url.pathname + url.search;
    const key = normalizePath(path);
    if (queued.has(key)) return;
    queued.add(key);
    queue.push(path);
  };
  const inScope = (path: string) =>
    homePath === "/" || normalizePath(path) === normalizePath(homePath) || path.startsWith(`${homePath.replace(/\/$/, "")}/`);
  enqueue(homePath);
  const known = [...(site.sitemap ?? []).flatMap(({ path }) => (path === null ? [] : [path])), ...options.seeds];
  for (const path of oneOfEachFirst(known, options.routeOf)) if (inScope(path)) enqueue(path);

  /** Checks one URL and returns the paths it leads to. */
  const visit = async (path: string): Promise<string[]> => {
    const skipThis = (reason: string, links: string[] = []) => {
      skip(path, reason);
      return links;
    };
    const answer = normalizePath(path) === normalizePath(homePath) ? home : await read(path);
    if (answer === null) return skipThis("rendered on request, so there is no built file to read");
    if (typeof answer === "string") return skipThis(answer);
    const probe = toProbe(answer, path, site);
    site.probes[normalizePath(path)] = probe;

    if (probe.redirect !== undefined) {
      const target = parseUrl(probe.redirect, servedOrigin);
      const own = target && sitePath(target, site);
      return skipThis("redirects to another page", own ? [own] : []);
    }
    if (answer.status !== 200) return skipThis(`answered with status ${answer.status}`);
    if (!isHtml(answer)) return inSitemap.has(normalizePath(path)) ? [] : skipThis("not an HTML page");

    const page = toPage(answer, path, options, servedOrigin, notes);
    if (page.refresh !== undefined) return skipThis("redirects to another page");
    probe.noindex = isNoindex(page);
    site.pages.push(page);
    return page.links.flatMap((href) => {
      const url = parseUrl(href, new URL(path, servedOrigin).href);
      const own = url && /^https?:$/.test(url.protocol) ? sitePath(url, site) : null;
      // Links with a query are usually filters and sorting of a page that is checked already.
      return own !== null && !own.includes("?") ? [own] : [];
    });
  };

  // One level of links at a time, queued in page order and not in the order of the answers:
  // with a page limit, every run has to check the same pages.
  for (let left = maxPages; left > 0 && queue.length > 0; ) {
    const level = queue.splice(0, left).map((path) => ({ path, links: [] as string[] }));
    left -= level.length;
    await each(level, options.concurrency, async (item) => {
      item.links = await visit(item.path);
    });
    for (const path of level.flatMap(({ links }) => links)) if (inScope(path) && !NOT_A_PAGE.test(path)) enqueue(path);
  }
  for (const path of queue) skip(path, `over the limit of ${maxPages} pages (change it with --max-pages)`);

  // Pages finish in any order; reports should not change from run to run.
  const order = new Map([...queued].map((path, index) => [path, index]));
  site.pages.sort((a, b) => (order.get(normalizePath(a.path)) ?? 0) - (order.get(normalizePath(b.path)) ?? 0));

  await probeTargets(site, options);
  return {
    site,
    skipped: [...skipped].map(([reason, paths]) => ({ reason, paths: paths.sort() })),
    notes: [...notes],
  };

  async function readSitemaps(start: string[]): Promise<string[] | undefined> {
    const pages: string[] = [];
    const pending = [...start];
    const seen = new Set<string>();
    let found = false;
    while (pending.length > 0 && seen.size < MAX_SITEMAPS) {
      const next = pending.shift();
      const url = next === undefined ? null : parseUrl(next, servedOrigin);
      if (!url || seen.has(url.pathname + url.search)) continue;
      seen.add(url.pathname + url.search);
      if (url.pathname.endsWith(".gz")) {
        notes.add(`The compressed sitemap ${url.pathname} was not read.`);
        continue;
      }
      // Sitemaps name the production domain, but this always reads them from the checked server.
      const answer = await read(url.pathname + url.search);
      if (!answer || typeof answer === "string" || answer.status !== 200 || isHtml(answer)) {
        if (named.length > 0) notes.add(`The sitemap ${url.pathname} could not be read.`);
        continue;
      }
      found = true;
      const file = parseSitemap(answer.body);
      pages.push(...file.pages);
      pending.push(...file.sitemaps);
    }
    return found ? [...new Set(pages)] : undefined;
  }
}

/** Requests the targets of canonicals and the share images that were not visited as pages. */
async function probeTargets(site: SiteData, options: CrawlOptions): Promise<void> {
  const own = new Set<string>();
  const external = new Set<string>();
  const add = (href: string, page: PageData, external_: boolean) => {
    const url = parseUrl(href, new URL(page.path, site.productionOrigin ?? site.servedOrigin).href);
    if (!url || !/^https?:$/.test(url.protocol)) return;
    const path = sitePath(url, site);
    if (path !== null) {
      if (!site.probes[normalizePath(path)]) own.add(path);
    } else if (external_ && options.requestOtherHosts && !isLoopback(url.hostname)) {
      external.add(url.href);
    }
  };
  for (const page of site.pages) {
    for (const href of page.canonicals) add(href, page, false);
    if (page.ogImages[0]) add(page.ogImages[0], page, true);
  }

  await each([...own], options.concurrency, async (path) => {
    const answer = await options.reader.get(path).catch(() => null);
    if (!answer) return;
    const probe = toProbe(answer, path, site);
    if (answer.status === 200 && isHtml(answer)) {
      probe.noindex = isNoindex(extractPage(answer.body, { path, headers: answer.headers }));
    }
    site.probes[normalizePath(path)] = probe;
  });
  await each([...external], options.concurrency, async (url) => {
    const answer = await request(url, PLAIN_AGENT, false).catch(() => null);
    if (answer) site.probes[url] = { status: answer.status };
  });
}

async function each<T>(items: T[], limit: number, run: (item: T) => Promise<void>): Promise<void> {
  const rest = [...items];
  const worker = async () => {
    for (let item = rest.shift(); item !== undefined; item = rest.shift()) await run(item);
  };
  await Promise.all(Array.from({ length: limit }, worker));
}

function isHtml(answer: Answer): boolean {
  return /\b(text\/html|application\/xhtml\+xml)\b/i.test(answer.contentType);
}

function toProbe(answer: Answer, path: string, site: SiteData): Probe {
  if (answer.status >= 300 && answer.status < 400 && answer.location) {
    const target = parseUrl(answer.location, new URL(path, site.servedOrigin).href);
    if (target) return { status: answer.status, redirect: sitePath(target, site) ?? target.href };
  }
  return { status: answer.status };
}

function toPage(answer: Answer, path: string, options: CrawlOptions, servedOrigin: string, notes: Set<string>): PageData {
  const headers = { ...answer.headers };
  const host = new URL(servedOrigin).hostname;
  // Vercel, Netlify and Cloudflare add this header to previews themselves. It is not the site's setting.
  if (headers["x-robots-tag"]?.trim() === "noindex" && (isPreviewHost(host) || host.endsWith(".vercel.app"))) {
    delete headers["x-robots-tag"];
    notes.add("The X-Robots-Tag: noindex header was ignored, because hosting platforms add it to preview addresses.");
  }
  const page = extractPage(answer.body, { path, headers });

  const rewrite = headers["x-middleware-rewrite"];
  const target = rewrite === undefined ? null : parseUrl(rewrite, servedOrigin);
  const route = options.routeOf?.(target ? target.pathname : path);
  if (route !== undefined) {
    page.route = route;
    const source = options.sourceOf?.(route);
    if (source) page.source = source;
  }
  return page;
}

/** The domain the site is meant for: what its sitemap says, then its homepage, then robots.txt. */
function productionOrigin(
  sitemapUrls: string[],
  home: Answer | string | null,
  robotsSitemaps: string[],
  { servedOrigin, homePath }: CrawlOptions,
): string | undefined {
  const usable = (values: string[]) =>
    values.flatMap((value) => {
      const url = parseUrl(value);
      return url && /^https?:$/.test(url.protocol) && !isLoopback(url.hostname) && !isPreviewHost(url.hostname) ? [url.origin] : [];
    });
  const counts = new Map<string, number>();
  for (const origin of usable(sitemapUrls)) counts.set(origin, (counts.get(origin) ?? 0) + 1);
  const [common] = [...counts].sort((a, b) => b[1] - a[1]);
  const canonicals = home && typeof home === "object" ? extractPage(home.body, { path: homePath }).canonicals : [];
  return common?.[0] ?? usable(canonicals)[0] ?? usable(robotsSitemaps)[0] ?? usable([servedOrigin])[0];
}

/** Puts one page of every route first, so a page limit still covers all templates. */
function oneOfEachFirst(paths: string[], routeOf?: (path: string) => string | undefined): string[] {
  const seen = new Set<string>();
  const first: string[] = [];
  const rest: string[] = [];
  for (const path of paths) {
    const group = routeOf?.(path) ?? path.replace(/\/[^/]*\/?$/, "");
    (seen.has(group) ? rest : first).push(path);
    seen.add(group);
  }
  return [...first, ...rest];
}
