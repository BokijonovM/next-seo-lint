import { describe, expect, it } from "vitest";
import { analyze, singlePageSite } from "../../src/core/analyze.js";
import { metadataFix } from "../../src/core/fixes.js";
import { extractPage } from "../../src/core/html.js";
import { diagnoseJson } from "../../src/core/json.js";
import { headerNoindex } from "../../src/core/page.js";
import { blockingRule, parseRobots } from "../../src/core/robots.js";
import { rules } from "../../src/core/rules/index.js";
import { shorten } from "../../src/core/text.js";
import { isPreviewHost, matchesGlob } from "../../src/core/url.js";
import { page, run, site } from "./helpers.js";

describe("rules", () => {
  it("has 12 rules: 8 errors and 4 warnings, each with an official source", () => {
    expect(rules.map(({ severity }) => severity)).toEqual([...Array(8).fill("error"), ...Array(4).fill("warning")]);
    for (const { sources } of rules) {
      for (const { url } of sources) {
        expect(new URL(url).hostname).toMatch(
          /^(developers|support)\.google\.com$|^www\.w3\.org$|^ogp\.me$|^developers\.openai\.com$|^support\.claude\.com$|^docs\.perplexity\.ai$/,
        );
      }
    }
  });
});

describe("robots.txt", () => {
  const blocks = (text: string, path: string, agent = "Googlebot") => blockingRule(parseRobots(text), agent, path) !== null;

  it.each([
    ["/fish", "/fish/salmon.html", true],
    ["/fish", "/Fish.asp", false],
    ["/fish/", "/fish", false],
    ["/*.php", "/folder/filename.php?parameters", true],
    ["/*.php$", "/filename.php?parameters", false],
    ["/fish*.php", "/fishheads/catfish.php?id=1", true],
    ["/$", "/", true],
    ["/$", "/page", false],
    ["/foo/ツ", "/foo/%E3%83%84", true],
  ])("Disallow: %s and %s", (rule, path, expected) => {
    expect(blocks(`User-agent: *\nDisallow: ${rule}`, path)).toBe(expected);
  });

  it("uses the most specific group and merges groups of one agent", () => {
    const text = "user-agent: googlebot\ndisallow: /a\n\nuser-agent: *\ndisallow: /b\n\nuser-agent: Googlebot/1.2\ndisallow: /c";
    expect([blocks(text, "/a"), blocks(text, "/b"), blocks(text, "/c")]).toEqual([true, false, true]);
  });

  it("ignores other fields between user agents, comments and Windows line breaks", () => {
    const text = "User-agent: a\r\nSitemap: https://x.example/s.xml\r\nUser-agent: Googlebot # ours\r\nDisallow: / # all";
    expect(blocks(text, "/x")).toBe(true);
    expect(parseRobots(text).sitemaps).toEqual(["https://x.example/s.xml"]);
  });

  it("treats an empty Disallow as allowed, and lets Allow win a tie", () => {
    expect(blocks("User-agent: *\nDisallow:", "/")).toBe(false);
    expect(blocks("User-agent: *\nDisallow: /a\nAllow: /a", "/a")).toBe(false);
  });
});

describe("HTML", () => {
  it("reads metadata, decodes entities and skips <noscript> and <template>", () => {
    const data = extractPage(
      `<head><TITLE>Fern &amp; Clay</TITLE><noscript><link rel="canonical" href="/no"></noscript>
       <meta name=description content="Mugs &amp; bowls"><template><title>No</title></template></head>
       <body><nav>menu words</nav><a href="/a?b=1&amp;c=2">x</a><main>Real text</main></body>`,
      { path: "/", headers: { link: '</c>; rel="canonical", </x.css>; rel=preload' } },
    );
    expect(data.titles).toEqual(["Fern & Clay"]);
    expect(data.descriptions).toEqual(["Mugs & bowls"]);
    expect(data.canonicals).toEqual(["/c"]);
    expect(data.links).toEqual(["/a?b=1&c=2"]);
    expect(data.words).toEqual(["x", "real", "text"]);
  });

  it("keeps JSON-LD exactly as written", () => {
    expect(extractPage('<script type="application/ld+json">{"a":"&amp; <b>"}</script>', { path: "/" }).jsonLd).toEqual([
      '{"a":"&amp; <b>"}',
    ]);
  });
});

describe("JSON", () => {
  it.each([
    ['{"a":1,}', "comma before the closing }"],
    ["[1,2", "closing ] is missing"],
    ["{'a':1}", "double quotes"],
    ['{"a" 1}', "colon"],
    ['{"a":"\\q"}', "backslash"],
    ['{"a":1} x', "extra text"],
    ['{"a":"b', "never closed"],
    ['{"a":', "ends too early"],
  ])("explains %s", (text, message) => {
    expect(diagnoseJson(text)?.message).toContain(message);
  });

  it("accepts valid JSON", () => {
    expect(diagnoseJson(' {"a":[1,-2.5e3,true,null,"\\u00e9\\n"],"b":{}} ')).toBeNull();
  });
});

describe("fixes", () => {
  const fields = () => ({ title: '"About"' });
  const fix = (source: Parameters<typeof page>[1], extra = {}) =>
    metadataFix({ pages: [{ ...page("/about", source), ...extra }], fields }, site());

  it("writes a whole metadata export when the file has none", () => {
    expect(fix({ source: { file: "app/about/page.tsx" } })).toMatchObject({
      file: "app/about/page.tsx",
      code: 'import type { Metadata } from "next";\n\nexport const metadata: Metadata = {\n  title: "About",\n};',
    });
  });

  it("writes only the field when the file already exports metadata", () => {
    expect(fix({ source: { file: "app/about/page.tsx", metadata: "static" } }).code).toBe('title: "About",');
  });

  it("writes JavaScript without types", () => {
    expect(fix({ source: { file: "app/about/page.jsx" } }).code).not.toContain("Metadata =");
    expect(fix({ source: { file: "app/about/page.jsx" } }).code).not.toContain("import type");
  });

  it("puts metadata of a client component in a layout", () => {
    const source = { file: "app/about/page.tsx", clientComponent: true, layout: { file: "app/about/layout.tsx", exists: false } };
    const result = fix({ source });
    expect(result.file).toBe("app/about/layout.tsx");
    expect(result.code).toContain("return children;");
  });

  it("uses next/head in the Pages Router", () => {
    const result = fix({ source: { file: "pages/about.tsx", router: "pages" } });
    expect(result.code).toContain("<title>About</title>");
    expect(result.code).not.toContain("metadata");
  });

  it("writes generateMetadata for a dynamic route", () => {
    const result = fix({ source: { file: "app/[slug]/page.tsx" } }, { route: "/[slug]" });
    expect(result.code).toContain("generateMetadata({ params }: { params: Promise<{ slug: string }> })");
    expect(result.code).toContain('// /about → "About"');
  });
});

describe("config", () => {
  const pages = [page("/", { head: "<title>T</title>" }), page("/admin/a", { head: "" })];

  it("changes severities and turns rules off", () => {
    expect(run("missing-description", { pages }, { rules: { "missing-description": "error" } })[0]?.severity).toBe("error");
    expect(run("missing-description", { pages }, { rules: { "missing-description": "off" } })).toEqual([]);
  });

  it("ignores paths", () => {
    expect(run("missing-title", { pages })).toHaveLength(1);
    expect(run("missing-title", { pages }, { ignorePaths: ["/admin/**"] })).toEqual([]);
  });

  it.each([
    ["/admin", "/admin/**", true],
    ["/admin/a/b", "/admin/**", true],
    ["/administrator", "/admin/**", false],
    ["/a/b", "/a/*", true],
    ["/a/b/c", "/a/*", false],
    ["/a.b", "/a.b", true],
    ["/axb", "/a.b", false],
  ])("%s against %s", (path, glob, expected) => {
    expect(matchesGlob(path, glob)).toBe(expected);
  });
});

it("runs only page rules on a single page", () => {
  const data = extractPage("<title></title>", { path: "/" });
  const found = new Set(analyze(singlePageSite(data, "https://example.com")).map(({ rule }) => rule));
  expect([...found]).toEqual(["missing-title", "missing-description", "broken-og-image"]);
});

it("reads X-Robots-Tag user agents", () => {
  expect(headerNoindex("googlebot: nofollow, noindex")).toBe(true);
  expect(headerNoindex("bingbot: noindex, googlebot: nofollow")).toBe(false);
  expect(headerNoindex("NONE")).toBe(true);
});

it("only treats generated hosts as previews", () => {
  expect(isPreviewHost("my-portfolio.vercel.app")).toBe(false);
  expect(isPreviewHost("my-beautiful-site.vercel.app")).toBe(false);
  expect(isPreviewHost("3f9c2a1b.shop.pages.dev")).toBe(true);
});

it("shortens text at a sentence or a word", () => {
  expect(shorten("One sentence here. Another one follows it.", 25)).toBe("One sentence here.");
  expect(shorten("words without any full stop at all", 15)).toBe("words without…");
});
