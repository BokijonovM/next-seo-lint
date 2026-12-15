import { Parser } from "htmlparser2";
import type { PageData } from "./types.js";

const SKIP_TEXT = new Set(["script", "style", "template", "noscript", "svg", "nav", "header", "footer", "title"]);
const VOID = new Set(["meta", "link", "br", "img", "input", "hr", "source", "base", "area", "col", "embed", "track", "wbr"]);
const MAX_WORDS = 5000;

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

export interface ExtractOptions {
  path: string;
  headers?: { "x-robots-tag"?: string | null; link?: string | null };
}

/**
 * Reads everything the rules need from one HTML document. Metadata counts wherever it appears:
 * Next.js streams it into <body> for some clients, and Google reads it there.
 */
export function extractPage(html: string, { path, headers = {} }: ExtractOptions): PageData {
  const page: PageData = {
    path,
    titles: [],
    descriptions: [],
    robotsMeta: [],
    xRobotsTag: headers["x-robots-tag"] ? [headers["x-robots-tag"]] : [],
    canonicals: canonicalsFromHeader(headers.link),
    ogImages: [],
    jsonLd: [],
    alternates: [],
    links: [],
    words: [],
  };

  const stack: string[] = [];
  let skipDepth = 0;
  let capture: { tag: string; text: string; kind: "title" | "jsonld" | "h1" | "p" } | null = null;

  const parser = new Parser(
    {
      onopentag(tag, attributes) {
        const inert = stack.includes("template") || stack.includes("noscript");
        if (!VOID.has(tag)) {
          stack.push(tag);
          if (SKIP_TEXT.has(tag)) skipDepth++;
        }
        if (inert) return;

        if (attributes["id"] === "__NEXT_DATA__") page.pagesRouter = true;
        if (tag === "title" && !stack.includes("svg")) {
          capture = { tag, text: "", kind: "title" };
        } else if (tag === "script" && /^application\/ld\+json\b/i.test(attributes["type"]?.trim() ?? "")) {
          capture = { tag, text: "", kind: "jsonld" };
        } else if (tag === "h1" && !page.heading) {
          capture = { tag, text: "", kind: "h1" };
        } else if (tag === "p" && !page.firstParagraph && skipDepth === 0) {
          capture = { tag, text: "", kind: "p" };
        } else if (tag === "meta") {
          readMeta(page, attributes);
        } else if (tag === "link") {
          const rel = (attributes["rel"] ?? "").toLowerCase().split(/\s+/);
          const href = attributes["href"];
          if (href === undefined) return;
          if (rel.includes("canonical")) page.canonicals.push(href);
          if (rel.includes("alternate") && attributes["hreflang"]) page.alternates.push(href);
        } else if (tag === "a" && attributes["href"] && attributes["download"] === undefined) {
          page.links.push(attributes["href"]);
        }
      },
      ontext(text) {
        if (capture) capture.text += text;
        if (skipDepth === 0 && stack.includes("body") && page.words.length < MAX_WORDS) {
          const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu);
          if (words) page.words.push(...words);
        }
      },
      onclosetag(tag) {
        if (VOID.has(tag)) return;
        if (capture?.tag === tag) {
          const text = capture.kind === "jsonld" ? capture.text : squash(capture.text);
          if (capture.kind === "title") page.titles.push(text);
          else if (capture.kind === "jsonld") page.jsonLd.push(text);
          else if (capture.kind === "h1") page.heading = text || undefined;
          else if (text.length >= 40) page.firstParagraph = text;
          capture = null;
        }
        const index = stack.lastIndexOf(tag);
        if (index === -1) return;
        for (const closed of stack.splice(index)) if (SKIP_TEXT.has(closed)) skipDepth--;
      },
    },
    { lowerCaseTags: true, lowerCaseAttributeNames: true, decodeEntities: true },
  );
  parser.write(html);
  parser.end();
  return page;
}

function readMeta(page: PageData, attributes: Record<string, string>): void {
  const content = attributes["content"] ?? "";
  const name = (attributes["name"] ?? "").trim().toLowerCase();
  const property = (attributes["property"] ?? name).trim().toLowerCase();
  if (name === "description") page.descriptions.push(squash(content));
  else if (name === "robots" || name === "googlebot") page.robotsMeta.push({ name, content });
  else if (property === "og:image" || property === "og:image:url") page.ogImages.push(content.trim());
  else if ((attributes["http-equiv"] ?? "").toLowerCase() === "refresh") {
    const target = /url\s*=\s*['"]?([^'"]+)/i.exec(content)?.[1];
    if (target) page.refresh = target.trim();
  }
}

function canonicalsFromHeader(link: string | null | undefined): string[] {
  if (!link) return [];
  return [...link.matchAll(/<([^>]*)>([^,<]*)/g)]
    .filter(([, , params]) => /rel\s*=\s*"?[^";]*\bcanonical\b/i.test(params ?? ""))
    .map(([, href]) => href ?? "");
}
