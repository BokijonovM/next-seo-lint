import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import type { PageSource } from "../core/types.js";
import { UserError } from "./errors.js";

const INTERNAL = new Set(["/_not-found", "/_global-error", "/_error", "/_app", "/_document", "/404", "/500"]);

interface ManifestRoute {
  page: string;
  regex: string;
}

export interface Project {
  dir: string;
  distDir: string;
  /** Folder with the finished site when next.config sets output: "export". */
  exportDir: string | null;
  basePath: string;
  trailingSlash: boolean;
  /** Pages that were rendered at build time, with the route they belong to. */
  prerendered: { path: string; route: string }[];
  /** Every page route of the app, for example "/products/[slug]". */
  routes: string[];
  routeOf: (path: string) => string | undefined;
  sourceOf: (route: string) => PageSource | undefined;
  robotsFile: string | undefined;
  sitemapFile: string | undefined;
  layout: { file: string; canonicalCode?: string } | undefined;
}

export function readJson<T>(file: string): T | undefined {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

/** Reads the finished production build in `dir`. */
export function readProject(dir: string): Project {
  const distDir = findDistDir(dir);
  if (!distDir) {
    const isNext = readJson<Record<string, Record<string, string> | undefined>>(join(dir, "package.json"));
    const hasNext = isNext?.["dependencies"]?.["next"] ?? isNext?.["devDependencies"]?.["next"];
    throw new UserError(
      hasNext
        ? "No production build found. Run `next build` first, then run next-seo-lint again."
        : "No Next.js build found here. Run this command in the folder of your Next.js app, after `next build`.\nTo check a site that is already running, use: npx next-seo-lint --url <url>",
    );
  }

  const server = readJson<{ config?: Record<string, unknown> }>(join(distDir, "required-server-files.json"));
  const config = server?.config ?? {};
  const extensions = (config["pageExtensions"] as string[] | undefined) ?? ["tsx", "ts", "jsx", "js"];
  const appRoutes = readJson<Record<string, string>>(join(distDir, "app-path-routes-manifest.json")) ?? {};
  const pagesManifest = readJson<Record<string, string>>(join(distDir, "server", "pages-manifest.json")) ?? {};
  const routesManifest = readJson<{
    basePath?: string;
    i18n?: { locales: string[]; defaultLocale: string } | null;
    staticRoutes?: ManifestRoute[];
    dynamicRoutes?: ManifestRoute[];
  }>(join(distDir, "routes-manifest.json"));
  const prerender = readJson<{ routes?: Record<string, { srcRoute?: string | null; dataRoute?: string | null }> }>(
    join(distDir, "prerender-manifest.json"),
  );

  const basePath = routesManifest?.basePath ?? "";
  const locales = routesManifest?.i18n?.locales ?? [];
  const defaultLocale = routesManifest?.i18n?.defaultLocale;
  const withoutLocale = (path: string) => {
    const [, first = "", ...rest] = path.split("/");
    return locales.includes(first) ? `/${rest.join("/")}` : path;
  };

  const appPages = Object.entries(appRoutes).filter(([key]) => key.endsWith("/page") || key === "/page");
  const pageRoutes = Object.keys(pagesManifest)
    .map(withoutLocale)
    .filter((route) => !route.startsWith("/api/") && route !== "/api");
  const routes = [...new Set([...appPages.map(([, route]) => route), ...pageRoutes])].filter((route) => !INTERNAL.has(route));

  const matchers = [...(routesManifest?.staticRoutes ?? []), ...(routesManifest?.dynamicRoutes ?? [])].map(
    ({ page, regex }) => ({ page, regex: new RegExp(regex) }),
  );
  const prerenderRoutes = prerender?.routes ?? {};

  const routeOf = (path: string): string | undefined => {
    let pathname = decode(path.split("?")[0] ?? "/");
    if (basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))) pathname = pathname.slice(basePath.length) || "/";
    const known = prerenderRoutes[pathname];
    if (known?.srcRoute && routes.includes(known.srcRoute)) return known.srcRoute;
    const local = withoutLocale(pathname) || "/";
    const match = matchers.find(({ regex }) => regex.test(local))?.page;
    return match && routes.includes(match) ? match : undefined;
  };

  // Pages Router: pages without data are plain .html files that only pages-manifest.json lists.
  const staticPages = Object.entries(pagesManifest)
    .filter(([, file]) => file.endsWith(".html"))
    .map(([route]) => route);
  const prerendered = [
    ...Object.entries(prerenderRoutes)
      // Route handlers such as /sitemap.xml are prerendered too, but have no page data.
      .filter(([, { dataRoute }]) => Boolean(dataRoute))
      .map(([path]) => path),
    ...staticPages,
  ]
    .filter((path) => !path.includes("[") && !INTERNAL.has(withoutLocale(path)))
    .map((path) => {
      const [, first = "", ...rest] = path.split("/");
      const isDefault = first === defaultLocale;
      const visible = isDefault ? `/${rest.join("/")}` : path;
      return { path: basePath + (visible === "/" && basePath ? "" : visible), route: routeOf(path) ?? path };
    });

  const sources = new Map<string, PageSource | undefined>();
  const find = (...candidates: string[]) => {
    const match = candidates.map((file) => join(dir, file)).find((file) => existsSync(file));
    return match ? toPosix(relative(dir, match)) : undefined;
  };
  const inRoots = (...names: string[]) => names.flatMap((name) => [name, `src/${name}`]);

  const sourceOf = (route: string): PageSource | undefined => {
    if (!sources.has(route)) sources.set(route, locate(route));
    return sources.get(route);
  };

  function locate(route: string): PageSource | undefined {
    // Parallel and intercepting routes share a URL with the real page, so plain folders go first.
    const keys = appPages
      .filter(([, target]) => target === route)
      .map(([key]) => key)
      .sort((a, b) => Number(/\/@|\/\(\.{1,3}\)/.test(a)) - Number(/\/@|\/\(\.{1,3}\)/.test(b)));
    for (const key of keys) {
      const file = find(...extensions.flatMap((extension) => inRoots(`app${key}.${extension}`)));
      if (file) return describe(dir, file, "app", extensions);
    }
    if (pageRoutes.includes(route)) {
      const base = route === "/" ? "/index" : route;
      const file = find(
        ...extensions.flatMap((extension) => inRoots(`pages${base}.${extension}`, `pages${base}/index.${extension}`)),
      );
      if (file) return describe(dir, file, "pages", extensions);
    }
    return undefined;
  }

  const isExport = config["output"] === "export" || existsSync(join(distDir, "export-detail.json"));
  const exportDetail = readJson<{ outDirectory?: string }>(join(distDir, "export-detail.json"));
  const exportDir = isExport
    ? ([exportDetail?.outDirectory, join(dir, "out")].find((path) => path !== undefined && existsSync(path)) ?? null)
    : null;

  const generated = ["next-sitemap.config.js", "next-sitemap.config.mjs", "next-sitemap.config.cjs", "next-sitemap.config.ts"];
  const layoutFile = find(...extensions.flatMap((extension) => inRoots(`app/layout.${extension}`)));
  const canonicalCode =
    layoutFile && /\balternates\s*:\s*\{[^{}]*\bcanonical\b[^{}]*\},?/.exec(readFileSync(join(dir, layoutFile), "utf8"))?.[0];
  return {
    dir,
    distDir,
    layout: layoutFile ? { file: layoutFile, ...(canonicalCode && { canonicalCode }) } : undefined,
    exportDir,
    basePath,
    trailingSlash: config["trailingSlash"] === true,
    prerendered,
    routes,
    routeOf,
    sourceOf,
    robotsFile: find(...inRoots("app/robots.ts", "app/robots.js", "app/robots.txt", "app/robots.txt/route.ts"), ...generated, "public/robots.txt"),
    sitemapFile: find(...inRoots("app/sitemap.ts", "app/sitemap.js", "app/sitemap.xml", "app/sitemap.xml/route.ts", "app/sitemap.tsx"), ...generated, "public/sitemap.xml"),
  };
}

function findDistDir(dir: string): string | null {
  const candidates = [".next"];
  for (const name of ["next.config.ts", "next.config.mts", "next.config.mjs", "next.config.js"]) {
    const file = join(dir, name);
    if (!existsSync(file)) continue;
    const custom = /\bdistDir\s*:\s*["'`]([^"'`$]+)["'`]/.exec(readFileSync(file, "utf8"))?.[1];
    if (custom) candidates.unshift(custom);
  }
  // `next dev` also writes to .next, but only `next build` creates BUILD_ID.
  return candidates.map((name) => resolve(dir, name)).find((path) => existsSync(join(path, "BUILD_ID"))) ?? null;
}

function describe(dir: string, file: string, router: "app" | "pages", extensions: string[]): PageSource {
  const code = readFileSync(join(dir, file), "utf8");
  const clientComponent = router === "app" && /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/.test(code);
  const dynamic = /\bexport\s+(?:async\s+)?(?:function|const)\s+generateMetadata\b|\bexport\s*\{[^}]*\bgenerateMetadata\b/.test(code);
  const fixed = /\bexport\s+(?:const|let|var)\s+metadata\b|\bexport\s*\{[^}]*\bmetadata\b/.test(code);
  const source: PageSource = {
    file,
    router,
    clientComponent,
    metadata: dynamic ? "dynamic" : fixed ? "static" : "none",
  };
  if (clientComponent) {
    const folder = posix.dirname(file);
    const existing = extensions.map((extension) => `${folder}/layout.${extension}`).find((path) => existsSync(join(dir, path)));
    source.layout = { file: existing ?? `${folder}/layout${posix.extname(file)}`, exists: existing !== undefined };
  }
  return source;
}

export function findNextBin(dir: string): string | null {
  try {
    const require = createRequire(join(dir, "package.json"));
    return join(dirname(require.resolve("next/package.json")), "dist", "bin", "next");
  } catch {
    return null;
  }
}

function decode(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}
