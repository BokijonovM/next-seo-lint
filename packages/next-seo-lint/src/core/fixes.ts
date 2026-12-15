import type { Fix, MetadataFields, MetadataRequest, PageData, SiteData } from "./types.js";
import { parseUrl, sitePath } from "./url.js";
import { shorten, unique } from "./text.js";

export const TODO = "TODO";

const quote = (value: string) => JSON.stringify(value);

export function suggestedTitle(page: PageData): string {
  return page.heading ?? `${TODO}: name this page`;
}

export function suggestedDescription(page: PageData): string {
  return page.firstParagraph
    ? shorten(page.firstParagraph, 160)
    : `${TODO}: say in one or two sentences what this page offers`;
}

function fieldLines(fields: MetadataFields): string[] {
  return [
    ...(fields.title !== undefined ? [`title: ${fields.title},`] : []),
    ...(fields.description !== undefined ? [`description: ${fields.description},`] : []),
    ...(fields.canonical !== undefined ? [`alternates: { canonical: ${fields.canonical} },`] : []),
    ...(fields.ogImage !== undefined ? [`openGraph: { images: [${fields.ogImage}] },`] : []),
    ...(fields.index !== undefined ? [`robots: { index: ${fields.index}, follow: true },`] : []),
  ];
}

/** Folder the app is served from (basePath), or "" at the root of the domain. */
export function basePath(site: SiteData): string {
  return site.homePath === "/" ? "" : site.homePath.replace(/\/$/, "");
}

/** The image that fixes suggest; files in public/ are served under the base path. */
export function suggestedImage(site: SiteData): string {
  return `${basePath(site)}/og.png`;
}

function headTags(fields: MetadataFields, origin: string): string[] {
  const text = (code: string) => JSON.parse(code) as string;
  const absolute = (code: string) => new URL(text(code), origin).href;
  return [
    ...(fields.title !== undefined ? [`<title>${escapeJsx(text(fields.title))}</title>`] : []),
    ...(fields.description !== undefined
      ? [`<meta name="description" content="${escapeAttribute(text(fields.description))}" />`]
      : []),
    ...(fields.canonical !== undefined ? [`<link rel="canonical" href="${absolute(fields.canonical)}" />`] : []),
    ...(fields.ogImage !== undefined ? [`<meta property="og:image" content="${absolute(fields.ogImage)}" />`] : []),
    ...(fields.index !== undefined ? [`<meta name="robots" content="${fields.index ? "index, follow" : "noindex"}" />`] : []),
  ];
}

const escapeAttribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const escapeJsx = (value: string) => (/[{}<>&]/.test(value) ? `{${quote(value)}}` : value);

function joinNotes(...notes: (string | undefined | false)[]): { note?: string } {
  const note = notes.filter(Boolean).join("\n");
  return note ? { note } : {};
}

/** Canonicals and images on the production domain show that metadataBase, or full URLs, are in use. */
function hasBaseUrl(site: SiteData): boolean {
  return site.pages.some((page) =>
    [...page.canonicals, ...page.ogImages].some((href) => {
      const url = parseUrl(href);
      return url !== null && url.origin === site.productionOrigin && sitePath(url, site) !== null;
    }),
  );
}

/**
 * Metadata to paste for one source file. A dynamic route renders several pages with one file, so
 * its snippet shows where each page's own value comes from.
 */
export function metadataFix({ pages, fields: fieldsFor, note }: MetadataRequest, site: SiteData): Fix {
  const [page] = pages;
  const { source } = page;
  const fields = fieldsFor(page);
  const typescript = !source || /\.[mc]?tsx?$/.test(source.file);
  const language = typescript ? "tsx" : "jsx";
  const usesPath = fields.canonical !== undefined || fields.ogImage !== undefined;
  const base =
    usesPath &&
    !hasBaseUrl(site) &&
    `Set your domain once in the metadata of the root layout: metadataBase: new URL(${quote(site.productionOrigin ?? "https://your-domain.com")}).`;

  const params = routeParams(page.route);
  if (usesPagesRouter(page)) {
    const origin = site.productionOrigin ?? "https://your-domain.com";
    const tags =
      params.length === 0
        ? headTags(fields, origin)
        : [
            ...(fields.title !== undefined ? [`<title>{item.title}</title>`] : []),
            ...(fields.description !== undefined ? [`<meta name="description" content={item.description} />`] : []),
            ...(fields.canonical !== undefined
              ? ['<link rel="canonical" href={' + templatePath(origin + basePath(site) + (page.route ?? "")) + "} />"]
              : []),
            ...headTags({ ...pick(fields, "ogImage"), ...pick(fields, "index") }, origin),
          ];
    const needsItem = params.length > 0 && (fields.title !== undefined || fields.description !== undefined);
    return {
      ...(source && { file: source.file }),
      language,
      code: [
        `import Head from "next/head";`,
        ``,
        ...(params.length > 0 ? examplesOf(pages, fieldsFor) : []),
        `<Head>`,
        ...tags.map((line) => `  ${line}`),
        `</Head>`,
      ].join("\n"),
      ...joinNotes(
        !source && `This goes in the file that renders ${page.path}.`,
        "Render this inside the page component, in place of the same tags if there are any.",
        needsItem && "Replace `item` with the data this page already loads.",
        note,
      ),
    };
  }

  const typeImport = typescript ? [`import type { Metadata } from "next";`, ``] : [];
  const annotation = typescript ? ": Metadata" : "";

  if (source?.clientComponent && source.layout) {
    const { file, exists } = source.layout;
    const object = [
      `export const metadata${annotation} = {`,
      ...fieldLines(fields).map((line) => `  ${line}`),
      `};`,
    ];
    return {
      file,
      language,
      code: [
        ...typeImport,
        ...object,
        ...(exists
          ? []
          : [
              ``,
              typescript
                ? `export default function Layout({ children }: { children: React.ReactNode }) {`
                : `export default function Layout({ children }) {`,
              `  return children;`,
              `}`,
            ]),
      ].join("\n"),
      ...joinNotes(
        exists
          ? `${source.file} is a client component and cannot export metadata, so this goes in the layout next to it.`
          : `${source.file} is a client component and cannot export metadata, so create this layout next to it.`,
        base,
        note,
      ),
    };
  }

  if (params.length > 0 || source?.metadata === "dynamic") {
    const examples = examplesOf(pages, fieldsFor);
    const dynamicFields: MetadataFields = {
      ...fields,
      ...(params.length > 0 && fields.canonical !== undefined && { canonical: templatePath(basePath(site) + (page.route ?? "")) }),
      ...(params.length > 0 && fields.title !== undefined && { title: `item.title` }),
      ...(params.length > 0 && fields.description !== undefined && { description: `item.description` }),
    };
    const needsItem = dynamicFields.title === "item.title" || dynamicFields.description === "item.description";
    const lines = fieldLines(dynamicFields);
    const perPage = needsItem || dynamicFields.canonical !== fields.canonical;

    if (source?.metadata === "dynamic") {
      return {
        file: source.file,
        language,
        code: [...(perPage ? examples : []), ...lines].join("\n"),
        ...joinNotes(
          "Put this in the object that `generateMetadata` in this file returns, in place of the same field if there is one.",
          needsItem && "Replace `item` with the data this page already loads.",
          base,
          note,
        ),
      };
    }
    const names = params.join(", ");
    const type = params.map((param) => `${param}: ${isCatchAll(page.route, param) ? "string[]" : "string"}`).join("; ");
    return {
      ...(source && { file: source.file }),
      language,
      code: [
        ...typeImport,
        ...(perPage ? examples : []),
        typescript
          ? `export async function generateMetadata({ params }: { params: Promise<{ ${type} }> }): Promise<Metadata> {`
          : `export async function generateMetadata({ params }) {`,
        `  const { ${names} } = await params;`,
        ...(needsItem ? [`  const item = await getItem(${names}); // ${TODO}: load the data this page shows`] : []),
        `  return {`,
        ...lines.map((line) => `    ${line}`),
        `  };`,
        `}`,
      ].join("\n"),
      ...joinNotes(
        source?.metadata === "static" && "This replaces the static `metadata` export in this file; move its other fields here.",
        base,
        note,
      ),
    };
  }

  if (source?.metadata === "static") {
    return {
      file: source.file,
      language,
      code: fieldLines(fields).join("\n"),
      ...joinNotes("Put this in the `metadata` export that this file already has, in place of the same field if there is one.", base, note),
    };
  }

  return {
    ...(source && { file: source.file }),
    language,
    code: [
      ...typeImport,
      `export const metadata${annotation} = {`,
      ...fieldLines(fields).map((line) => `  ${line}`),
      `};`,
    ].join("\n"),
    ...joinNotes(!source && `Add this to the file that renders ${page.path}.`, base, note),
  };
}

function examplesOf(pages: PageData[], fieldsFor: MetadataRequest["fields"]): string[] {
  return pages.slice(0, 3).map((item) => {
    const own = fieldsFor(item);
    const value = own.title ?? own.description ?? own.canonical ?? own.ogImage;
    return value === undefined ? `// ${item.path}` : `// ${item.path} → ${value}`;
  });
}

function pick(fields: MetadataFields, key: keyof MetadataFields): MetadataFields {
  return fields[key] === undefined ? {} : { [key]: fields[key] };
}

/** One request per source file, so every file that needs a change gets its own snippet. */
export function metadataFixes(
  pages: PageData[],
  fields: MetadataRequest["fields"],
  note?: string,
): MetadataRequest[] {
  return bySourceFile(pages).map((group) => ({ pages: group, fields, ...(note !== undefined && { note }) }));
}

export function sourceKey(page: PageData): string {
  return page.source?.file ?? page.route ?? page.path;
}

const usesPagesRouter = (page: PageData) => (page.source ? page.source.router === "pages" : page.pagesRouter === true);

/** True when the fix is a whole `metadata` export or function, of which a file can have only one. */
export function writesWholeExport(page: PageData): boolean {
  const { source } = page;
  if (usesPagesRouter(page)) return false;
  if (!source) return true;
  return source.metadata === "none";
}

export function bySourceFile(pages: PageData[]): [PageData, ...PageData[]][] {
  const groups = new Map<string, [PageData, ...PageData[]]>();
  for (const page of pages) {
    const key = sourceKey(page);
    const group = groups.get(key);
    if (group) group.push(page);
    else groups.set(key, [page]);
  }
  return [...groups.values()];
}

export function metadataCanonical(page: PageData): string {
  return quote(page.path);
}

export function literal(value: string): string {
  return quote(value);
}

function routeParams(route = ""): string[] {
  return unique([...route.matchAll(/\[{1,2}(?:\.\.\.)?([^\]]+)\]{1,2}/g)].map((match) => match[1] ?? "").filter(Boolean));
}

function isCatchAll(route = "", param: string): boolean {
  return route.includes(`[...${param}]`);
}

function templatePath(route: string): string {
  const path = route.replace(/\[{1,2}(\.\.\.)?([^\]]+)\]{1,2}/g, (_, rest: string | undefined, name: string) =>
    rest ? `\${${name}.join("/")}` : `\${${name}}`,
  );
  return `\`${path}\``;
}

export const JSON_LD_SCRIPT = `<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{
    __html: JSON.stringify(jsonLd).replace(/</g, "\\\\u003c"),
  }}
/>`;
