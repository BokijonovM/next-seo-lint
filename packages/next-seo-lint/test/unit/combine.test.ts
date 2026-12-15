import { expect, it } from "vitest";
import { analyze } from "../../src/core/analyze.js";
import { page, site } from "./helpers.js";

const fixesOf = (data: Parameters<typeof site>[0], config = {}) =>
  Object.fromEntries(analyze(site(data), config).map((finding) => [finding.rule, finding.fixes[0]]));

it("gives every metadata problem of a file the same complete block", () => {
  const contact = page("/contact", { head: "", body: "<h1>Contact</h1>", source: { file: "app/contact/page.tsx" } });
  const fixes = fixesOf({ pages: [page("/"), contact] });
  const code = fixes["missing-title"]?.code ?? "";
  expect(code).toContain('title: "Contact"');
  expect(code).toContain("description:");
  expect(code).toContain("openGraph:");
  expect(fixes["missing-description"]?.code).toBe(code);
  expect(fixes["broken-og-image"]?.code).toBe(code);
  expect(fixes["missing-title"]?.note).toContain("missing-description, broken-og-image");
});

it("keeps fixes apart when the file already exports metadata, and leaves out ignored rules", () => {
  const source = { file: "app/contact/page.tsx" };
  const head = "";
  const fixed = page("/contact", { head, source: { ...source, metadata: "static" } });
  expect(fixesOf({ pages: [page("/"), fixed] })["missing-title"]?.code).toBe('title: "contact",');

  const none = page("/contact", { head, source });
  const fixes = fixesOf({ pages: [page("/"), none] }, { rules: { "broken-og-image": "off" } });
  expect(fixes["missing-title"]?.code).not.toContain("openGraph");
});

it("gives both robots.txt problems one file that solves them", () => {
  const data = {
    robotsTxt: "User-agent: *\nDisallow: /shop\nDisallow: /cart\n\nUser-agent: OAI-SearchBot\nUser-agent: GPTBot\nDisallow: /",
    sitemapPaths: ["/shop"],
  };
  const fixes = fixesOf(data);
  expect(fixes["robots-blocks-pages"]?.code).toBe(fixes["ai-search-blocked"]?.code);
  expect(fixes["robots-blocks-pages"]?.code).not.toMatch(/\/shop|OAI-SearchBot/);
  expect(fixes["robots-blocks-pages"]?.code).toMatch(/"\/cart"[\s\S]*"GPTBot"/);

  // Someone who blocks AI search on purpose must not get a fix that allows it.
  const ignored = fixesOf(data, { rules: { "ai-search-blocked": "off" } });
  expect(ignored["robots-blocks-pages"]?.code).toContain("OAI-SearchBot");
});

it("points at the layout when it sets one canonical for every page", () => {
  const toHome = (path: string, body: string) =>
    page(path, { head: '<title>T</title><link rel="canonical" href="https://shop.example/">', body });
  const [finding] = analyze(
    site({
      pages: [page("/"), toHome("/a", "<p>First page text</p>"), toHome("/b", "<p>Second other words</p>")],
      layout: { file: "app/layout.tsx", canonicalCode: 'alternates: { canonical: "/" },' },
    }),
  );
  expect(finding?.rule).toBe("canonical-all-home");
  expect(finding?.fixes[0]).toMatchObject({ file: "app/layout.tsx", code: '- alternates: { canonical: "/" },' });
});

it("fixes a wrong host once when several files share it", () => {
  const local = (path: string) =>
    page(path, { head: `<title>${path}</title><link rel="canonical" href="http://localhost:3000${path}">` });
  const finding = analyze(site({ pages: [page("/"), local("/a"), local("/b")] })).find(({ rule }) => rule === "bad-canonical");
  expect(finding?.fixes).toHaveLength(1);
  expect(finding?.fixes[0]?.code).toBe('metadataBase: new URL("https://shop.example"),');
});
