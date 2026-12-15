import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { type Project, readJson } from "./project.js";

export interface Answer {
  status: number;
  contentType: string;
  headers: { "x-robots-tag"?: string; link?: string; "x-middleware-rewrite"?: string };
  /** Location header, as sent. */
  location?: string;
  body: string;
}

/** Answers requests for paths of the site, from a server or from files on disk. */
export interface Reader {
  /** Returns null when it is not known how the site would answer. */
  get: (path: string, options?: { body?: boolean }) => Promise<Answer | null>;
}

// Next.js sends metadata in <head> to crawlers it knows to need that, and streams it into <body>
// for everyone else. Bingbot is on that list and reads pages like a normal visitor otherwise.
export const BINGBOT =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/131.0.0.0 Safari/537.36";
export const PLAIN_AGENT = "Mozilla/5.0 (compatible; next-seo-lint)";

const TIMEOUT = 30_000;

export function httpReader(origin: string, agent: string): Reader {
  return {
    async get(path, { body = true } = {}) {
      return request(new URL(path, origin).href, agent, body);
    },
  };
}

export async function request(url: string, agent: string, readBody: boolean): Promise<Answer> {
  const response = await fetch(url, {
    redirect: "manual",
    headers: { "user-agent": agent, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const header = (name: string) => response.headers.get(name) ?? undefined;
  const location = header("location");
  let body = "";
  if (readBody) body = await response.text();
  else await response.body?.cancel();
  const robots = header("x-robots-tag");
  const link = header("link");
  const rewrite = header("x-middleware-rewrite");
  return {
    status: response.status,
    contentType: header("content-type") ?? "",
    headers: {
      ...(robots !== undefined && { "x-robots-tag": robots }),
      ...(link !== undefined && { link }),
      ...(rewrite !== undefined && { "x-middleware-rewrite": rewrite }),
    },
    ...(location !== undefined && { location }),
    body,
  };
}

const TYPES: Record<string, string> = { html: "text/html", xml: "application/xml", txt: "text/plain" };

function file(path: string, status = 200, headers: Answer["headers"] = {}): Answer {
  const extension = path.replace(/\.body$/, "").split(".").at(-1) ?? "";
  const contentType = TYPES[extension] ?? "application/octet-stream";
  const text = extension in TYPES;
  return { status, contentType, headers, body: text ? readFileSync(path, "utf8") : "" };
}

const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

/** Reads the folder that `output: "export"` creates. It is the whole site, so a missing file is a 404. */
export function exportReader(project: Project, folder: string): Reader {
  const rewritten = existsSync(join(folder, "_redirects"));
  return {
    get(path) {
      const pathname = withoutBase(project, path);
      const clean = pathname.replace(/\/$/, "");
      const match = [join(folder, pathname), join(folder, `${clean}.html`), join(folder, clean, "index.html")].find(isFile);
      if (match) return Promise.resolve(file(match));
      return Promise.resolve(rewritten ? null : { status: 404, contentType: "text/html", headers: {}, body: "" });
    },
  };
}

/** Reads pages that `next build` rendered. Anything rendered on request is unknown. */
export function buildReader(project: Project): Reader {
  const app = join(project.distDir, "server", "app");
  const pages = join(project.distDir, "server", "pages");
  return {
    get(path) {
      const pathname = withoutBase(project, path).replace(/(.)\/$/, "$1");
      const name = pathname === "/" ? "/index" : pathname;
      const html = [join(app, `${name}.html`), join(pages, `${name}.html`)].find(isFile);
      if (html) {
        const meta = readJson<{ status?: number; headers?: Record<string, string>; postponed?: unknown }>(
          html.replace(/\.html$/, ".meta"),
        );
        // A partly prerendered page can get its metadata on request, so its file proves nothing.
        if (meta?.postponed !== undefined) return Promise.resolve(null);
        const robots = meta?.headers?.["x-robots-tag"];
        return Promise.resolve(file(html, meta?.status ?? 200, robots ? { "x-robots-tag": robots } : {}));
      }
      const other = [join(app, `${name}.body`), join(project.dir, "public", pathname)].find(isFile);
      return Promise.resolve(other ? file(other) : null);
    },
  };
}

function withoutBase(project: Project, path: string): string {
  const pathname = decodeURIComponentSafe(path.split("?")[0] ?? "/");
  const { basePath } = project;
  const own = basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`));
  const result = own ? pathname.slice(basePath.length) || "/" : pathname;
  return result.split("/").includes("..") ? "/" : result;
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
