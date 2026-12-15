import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addScript, planInit } from "../../src/node/init.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "seo-lint-init-"));
  mkdirSync(join(root, ".git"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const PACKAGE = '{\n  "name": "app",\n  "files": ["a", "b"],\n  "scripts": {\n    "build": "next build"\n  },\n  "dependencies": { "next": "16.0.0" }\n}\n';
const put = (files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(root, name, ".."), { recursive: true });
    writeFileSync(join(root, name), text);
  }
};
const read = (name: string) => readFileSync(join(root, name), "utf8");
const apply = (dir = root) => {
  const plan = planInit(dir, "0.1.0");
  for (const change of plan.changes) change.write();
  return plan;
};

describe("init", () => {
  it("adds a script and a workflow, and keeps the formatting of package.json", () => {
    put({ "package.json": PACKAGE, "package-lock.json": "{}" });
    apply();
    expect(read("package.json")).toBe(
      PACKAGE.replace('"next build"\n', '"next build",\n    "seo": "npx --yes next-seo-lint@0.1.0"\n'),
    );
    expect(read(".github/workflows/seo-lint.yml")).toMatch(/npm ci[\s\S]*npm run build[\s\S]*npm run seo/);
  });

  it.each([
    ["pnpm-lock.yaml", "lockfileVersion: '9.0'", "pnpm dlx", "pnpm install --frozen-lockfile"],
    ["yarn.lock", "# yarn lockfile v1", "npx --yes", "yarn install --frozen-lockfile"],
    ["yarn.lock", "__metadata:\n  version: 8", "yarn dlx", "yarn install --immutable"],
    ["bun.lock", "{}", "bunx", "bun install --frozen-lockfile"],
  ])("detects %s", (lockfile, text, runner, install) => {
    put({ "package.json": PACKAGE, [lockfile]: text });
    apply();
    expect(read("package.json")).toContain(`"seo": "${runner} next-seo-lint@0.1.0"`);
    expect(read(".github/workflows/seo-lint.yml")).toContain(`- run: ${install}\n`);
  });

  it("writes the workflow of a monorepo app to the repository root", () => {
    put({ "apps/web/package.json": PACKAGE, "package.json": '{"packageManager":"pnpm@9.15.3"}', "pnpm-lock.yaml": "" });
    apply(join(root, "apps/web"));
    const text = read(".github/workflows/seo-lint.yml");
    expect(text).toContain("working-directory: apps/web");
    expect(text).not.toContain("version: 10");
  });

  it("never overwrites: a second run changes nothing", () => {
    put({ "package.json": PACKAGE, ".github/workflows/seo-lint.yml": "mine" });
    expect(apply().changes).toHaveLength(1);
    expect(read(".github/workflows/seo-lint.yml")).toBe("mine");
    expect(apply().changes).toHaveLength(0);
  });

  it("keeps a different script with the same name and still runs the check in CI", () => {
    put({ "package.json": PACKAGE.replace('"build"', '"seo": "other-tool",\n    "build"') });
    const plan = apply();
    expect(plan.kept[0]).toContain("other-tool");
    expect(read("package.json")).toContain('"seo": "other-tool"');
    expect(read(".github/workflows/seo-lint.yml")).toContain("- run: npx --yes next-seo-lint@0.1.0\n");
  });

  it("refuses a folder that is not a Next.js app", () => {
    expect(() => planInit(root, "0.1.0")).toThrow("No package.json");
    put({ "package.json": "{}" });
    expect(() => planInit(root, "0.1.0")).toThrow("does not list `next`");
  });

  it.each([["{}"], ['{"scripts":{}}'], ['{\n\t"scripts": {\n\t\t"a": "echo \\"}\\""\n\t}\n}']])("adds a script to %s", (text) => {
    const json = JSON.parse(text) as { scripts?: Record<string, string> };
    expect(JSON.parse(addScript(text, json, "seo", "x"))).toEqual({ ...json, scripts: { ...json.scripts, seo: "x" } });
  });
});
