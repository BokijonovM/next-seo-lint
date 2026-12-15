import { analyze } from "../core/analyze.js";
import type { Finding, LintConfig } from "../core/types.js";
import { crawl, type CrawlResult, type Skipped } from "./crawl.js";
import { messageOf, UserError } from "./errors.js";
import { findNextBin, type Project, readProject } from "./project.js";
import { BINGBOT, buildReader, exportReader, httpReader, PLAIN_AGENT, type Reader } from "./readers.js";
import { ServerError, startServer } from "./server.js";

export interface Report {
  version: string;
  /** "server": `next start`; "files": built HTML files; "url": a running site. */
  mode: "server" | "files" | "url";
  target: string;
  summary: { errors: number; warnings: number; pagesChecked: number; pagesSkipped: number };
  findings: Finding[];
  checked: string[];
  skipped: Skipped[];
  /** Routes of the app that no checked page belongs to. */
  routesNotChecked: string[];
  notes: string[];
}

export interface LintOptions {
  version: string;
  maxPages: number;
  config: LintConfig;
  /** Called with a short line when a slow step starts. */
  progress: (message: string) => void;
}

export async function lintUrl(input: string, options: LintOptions): Promise<Report> {
  const address = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new UserError(`"${input}" is not a valid URL. Example: --url https://example.com`);
  }

  options.progress(`Checking ${url.origin}`);
  const notes: string[] = [];
  let reader: Reader = httpReader(url.origin, BINGBOT);
  let first;
  try {
    first = await reader.get(url.pathname);
    if (first && [401, 403, 406, 429, 503].includes(first.status)) {
      // Firewalls often refuse a Bingbot that does not come from Microsoft's network.
      const plain = httpReader(url.origin, PLAIN_AGENT);
      const second = await plain.get(url.pathname);
      if (second && second.status < 400) {
        reader = plain;
        first = second;
        notes.push("The site refused the Bingbot user agent, so pages were requested as next-seo-lint.");
      }
    }
  } catch (error) {
    throw new UserError(`Could not reach ${url.href} (${messageOf(error)}).`);
  }

  // Follow a redirect to the real host, such as example.com to www.example.com.
  const location = first?.location === undefined ? null : new URL(first.location, url);
  if (first && first.status >= 300 && first.status < 400 && location && location.origin !== url.origin) {
    if (location.hostname.replace(/^www\./, "") !== url.hostname.replace(/^www\./, "")) {
      throw new UserError(`${url.href} redirects to another site: ${location.href}\nRun the check on that address if it is yours.`);
    }
    const agent = notes.length > 0 ? PLAIN_AGENT : BINGBOT;
    url = new URL(url.pathname, location.origin);
    reader = httpReader(url.origin, agent);
  }

  const result = await crawl({
    reader,
    servedOrigin: url.origin,
    homePath: url.pathname,
    basePath: "",
    seeds: [],
    maxPages: options.maxPages,
    concurrency: 4,
    requestOtherHosts: true,
  });
  result.notes.unshift(...notes);
  return toReport(result, "url", url.href, options);
}

export async function lintBuild(dir: string, options: LintOptions): Promise<Report> {
  const project = readProject(dir);
  if (project.exportDir) {
    options.progress("Reading the exported site");
    return lintFiles(project, exportReader(project, project.exportDir), options, []);
  }

  const nextBin = findNextBin(dir);
  if (!nextBin) throw new UserError("The `next` package was not found. Install your dependencies first.");

  try {
    return await lintServer(project, dir, nextBin, options);
  } catch (error) {
    if (!(error instanceof ServerError)) throw error;
    return lintFiles(project, buildReader(project), options, [
      `\`next start\` did not work (${error.message}), so only pages that were rendered at build time were checked.`,
    ]);
  }
}

async function lintServer(project: Project, dir: string, nextBin: string, options: LintOptions): Promise<Report> {
  options.progress("Starting your build with `next start`");
  const server = await startServer(dir, nextBin);
  try {
    options.progress("Checking pages");
    const reader = httpReader(server.origin, BINGBOT);
    const result = await crawl({ ...projectOptions(project), reader, servedOrigin: server.origin, maxPages: options.maxPages });
    // Pages after the crash would look broken, so a half-finished check is not reported.
    if (!(await server.alive())) throw new ServerError(server.errors() || "it ended during the check");
    const failed = result.skipped.some(({ reason }) => /status 5\d\d/.test(reason));
    const errors = server.errors();
    if (failed && errors) result.notes.push(`Some pages failed, and the server printed: ${errors}`);
    return toReport(result, "server", dir, options, project);
  } finally {
    await server.stop();
  }
}

async function lintFiles(project: Project, reader: Reader, options: LintOptions, notes: string[]): Promise<Report> {
  const result = await crawl({
    ...projectOptions(project),
    reader,
    // No server runs, so this name only serves to resolve relative URLs.
    servedOrigin: "http://next-seo-lint.invalid",
    maxPages: options.maxPages,
  });
  result.notes.unshift(...notes, "Headers and redirects from next.config, your proxy file or your host were not checked.");
  return toReport(result, "files", project.exportDir ?? project.distDir, options, project);
}

function projectOptions(project: Project) {
  return {
    homePath: project.basePath || "/",
    basePath: project.basePath,
    seeds: project.prerendered.map(({ path }) => path),
    concurrency: 8,
    requestOtherHosts: false,
    routeOf: project.routeOf,
    sourceOf: project.sourceOf,
    robotsFile: project.robotsFile,
    sitemapFile: project.sitemapFile,
    layout: project.layout,
  };
}

function toReport(
  { site, skipped, notes }: CrawlResult,
  mode: Report["mode"],
  target: string,
  options: LintOptions,
  project?: Project,
): Report {
  if (site.pages.length === 0) {
    const reasons = skipped.map(({ reason, paths }) => `${paths.slice(0, 3).join(", ")}: ${reason}`);
    throw new UserError(["No page could be checked.", ...notes, ...reasons].join("\n"));
  }
  const findings = analyze(site, options.config);
  const reached = new Set(site.pages.map((page) => page.route));
  const touched = new Set(
    skipped.filter(({ reason }) => !reason.startsWith("rendered on request")).flatMap(({ paths }) => paths.map((path) => project?.routeOf(path))),
  );
  const count = (severity: string) => findings.filter((finding) => finding.severity === severity).length;
  return {
    version: options.version,
    mode,
    target,
    summary: {
      errors: count("error"),
      warnings: count("warning"),
      pagesChecked: site.pages.length,
      pagesSkipped: skipped.reduce((sum, { paths }) => sum + paths.length, 0),
    },
    findings,
    checked: site.pages.map(({ path }) => path),
    skipped,
    routesNotChecked: (project?.routes ?? []).filter((route) => !reached.has(route) && !touched.has(route)).sort(),
    notes,
  };
}
