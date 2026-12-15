import { beforeAll, describe, expect, it } from "vitest";
import { build, env, fixture, report, runningServers } from "./helpers.js";

const byRule = (result: ReturnType<typeof report>) => new Map(result.findings.map((finding) => [finding.rule, finding]));

describe("Pages Router with basePath and distDir", () => {
  const dir = fixture("pages-router");
  beforeAll(() => build(dir));

  it("maps pages to files and writes fixes for next/head", () => {
    const result = report(dir);
    expect(result.checked.sort()).toEqual(["/docs", "/docs/about", "/docs/blog/one", "/docs/blog/two"]);
    const findings = byRule(result);
    expect(findings.get("missing-title")?.pages).toEqual([{ path: "/docs/about", route: "/about", file: "pages/about/index.jsx" }]);
    expect(findings.get("missing-title")?.fixes[0]?.code).toContain("<title>About these docs</title>");
    expect(findings.get("duplicate-title")?.fixes[0]?.code).toContain("<title>{item.title}</title>");
    expect(findings.get("broken-og-image")?.fixes[0]?.code).toContain("https://guides.example/docs/og.png");
    expect(findings.get("broken-sitemap-url")?.pages[0]?.file).toBe("public/sitemap.xml");
    expect(result.findings).toHaveLength(5);
  });
});

describe('output: "export"', () => {
  const dir = fixture("static-export");
  beforeAll(() => build(dir));

  it("reads the exported files, where a missing file is a 404", () => {
    const result = report(dir);
    expect(result.mode).toBe("files");
    const findings = byRule(result);
    expect(findings.get("bad-canonical")?.message).toContain("404");
    expect(findings.get("missing-title")?.fixes[0]?.file).toBe("app/client/layout.jsx");
    expect(result.findings).toHaveLength(3);
    expect(result.routesNotChecked).toEqual([]);
  });
});

describe("a server that cannot start", () => {
  const dir = fixture("needs-env");
  beforeAll(() => build(dir));

  it("reads the built pages and says what was not checked", () => {
    const result = report(dir);
    expect(result.mode).toBe("files");
    expect(result.notes[0]).toContain("FIXTURE_DATABASE_URL is not set");
    expect(result.routesNotChecked).toEqual(["/account"]);
    expect(result.findings.map(({ rule }) => rule)).toEqual(["missing-title"]);
    expect(runningServers()).toEqual([]);
  });
});

describe("a server that ends during the check", () => {
  it("falls back to the built pages instead of reporting half a site", () => {
    env["FIXTURE_DATABASE_URL"] = "set";
    try {
      const result = report(fixture("needs-env"));
      expect(result.mode).toBe("files");
      expect(result.notes[0]).toContain("The database connection was lost");
      expect(result.routesNotChecked).toEqual(["/account"]);
      expect(runningServers()).toEqual([]);
    } finally {
      delete env["FIXTURE_DATABASE_URL"];
    }
  });
});

describe("middleware that hides the locale", () => {
  const dir = fixture("rewrites");
  beforeAll(() => build(dir));

  it("finds the file behind the rewritten URL", () => {
    const result = report(dir);
    expect(result.mode).toBe("server");
    expect(result.checked).toEqual(["/", "/about"]);
    const [finding] = result.findings;
    expect(finding?.rule).toBe("missing-description");
    expect(finding?.pages[0]).toMatchObject({ path: "/about", route: "/[locale]/about", file: "app/[locale]/about/page.jsx" });
    expect(result.findings).toHaveLength(1);
  });
});
