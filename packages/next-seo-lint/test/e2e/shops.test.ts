import type { ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { rules } from "../../src/core/rules/index.js";
import { BINGBOT } from "../../src/node/readers.js";
import { build, cli, CLI, example, nextBin, report, runningServers, start, waitFor } from "./helpers.js";

const broken = example("broken-shop");
const fixed = example("fixed-shop");

beforeAll(() => {
  build(broken);
  build(fixed);
});

describe("the current build", () => {
  it("finds every rule in broken-shop", () => {
    const result = report(broken);
    expect(new Set(result.findings.map(({ rule }) => rule))).toEqual(new Set(rules.map(({ id }) => id)));
    expect(result.mode).toBe("server");
    expect(result.summary).toEqual({ errors: 9, warnings: 5, pagesChecked: 12, pagesSkipped: 2 });
    for (const finding of result.findings) {
      expect(finding.fixes.length).toBeGreaterThan(0);
      expect(finding.pages.every(({ file }) => file !== undefined)).toBe(true);
    }
  });

  it("finds nothing in fixed-shop, including its page with streamed metadata", () => {
    const result = report(fixed);
    expect(result.findings).toEqual([]);
    expect(result.checked).toContain("/search");
    expect(result.checked).toHaveLength(12);
  });

  it("uses exit codes 0 and 1 and prints readable text", () => {
    const bad = cli(broken);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain("app/blog/glaze-guide/page.tsx");
    expect(bad.stdout).toContain("9 errors, 5 warnings");
    const good = cli(fixed);
    expect(good.status).toBe(0);
    expect(good.stdout).toContain("No problems found");
  });

  it("prints what the README shows", () => {
    const readme = readFileSync(join(broken, "../../README.md"), "utf8");
    const shown = /```text\n([\s\S]*?)\n```/.exec(readme)?.[1]?.split("\n\n…\n\n") ?? [];
    expect(shown).toHaveLength(2);
    const { stdout } = cli(broken);
    for (const part of shown) expect(stdout).toContain(part);
  });

  it("obeys --ignore and --max-pages", () => {
    const result = report(broken, "--ignore", "bad-canonical", "--ignore", "missing-title", "--max-pages", "3");
    expect(result.findings.map(({ rule }) => rule)).not.toContain("bad-canonical");
    expect(result.checked).toHaveLength(3);
    expect(result.skipped.some(({ reason }) => reason.includes("limit of 3 pages"))).toBe(true);
  });
});

describe("errors", () => {
  let dir: string;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const temp = () => (dir = mkdtempSync(join(tmpdir(), "seo-lint-")));

  it("says to build first", () => {
    temp();
    writeFileSync(join(dir, "package.json"), '{"dependencies":{"next":"16"}}');
    const { status, stderr } = cli(dir);
    expect(status).toBe(2);
    expect(stderr).toContain("next build");
  });

  it.each([
    [["--max-pages", "0"], "--max-pages"],
    [["--ignore", "nope"], "Unknown rule"],
    [["--nope"], "--nope"],
    [["nope"], "Unknown command"],
    [["--url", "http://localhost:1"], "Could not reach"],
  ])("exits with 2 for %j", (args, text) => {
    const { status, stderr } = cli(temp(), ...args);
    expect(status).toBe(2);
    expect(stderr).toContain(text);
  });

  it.each([
    ["{", "not valid JSON"],
    ['{"rule":{}}', 'Unknown setting "rule"'],
    ['{"rules":{"bad-canonical":"loud"}}', '"error", "warning" or "off"'],
    ['{"ignorePaths":["admin"]}', "start with"],
  ])("explains the config %s", (config, text) => {
    temp();
    writeFileSync(join(dir, "seo-lint.config.json"), config);
    const { status, stderr } = cli(dir);
    expect(status).toBe(2);
    expect(stderr).toContain(text);
  });
});

describe("--url", () => {
  let server: ChildProcess;
  beforeAll(async () => {
    server = start(broken, [nextBin(broken), "start", "-p", "4817", "-H", "localhost"]);
    await waitFor(() => fetch("http://localhost:4817").then((answer) => answer.ok, () => false));
  });
  afterAll(async () => {
    server.kill();
    await waitFor(() => runningServers().length === 0);
  });

  it("checks a running site without knowing its files", () => {
    const result = report(broken, "--url", "http://localhost:4817");
    expect(result.mode).toBe("url");
    expect(new Set(result.findings.map(({ rule }) => rule)).size).toBe(12);
    expect(result.findings.find(({ rule }) => rule === "missing-title")?.pages[0]).toEqual({ path: "/contact" });
  });

  it("reads seo-lint.config.json from the current folder", () => {
    const dir = mkdtempSync(join(tmpdir(), "seo-lint-"));
    try {
      const config = { rules: { "missing-title": "off", "duplicate-title": "error" }, ignorePaths: ["/blog/**"] };
      writeFileSync(join(dir, "seo-lint.config.json"), JSON.stringify(config));
      const { findings } = report(dir, "--url", "http://localhost:4817");
      const found = new Map(findings.map((finding) => [finding.rule, finding]));
      expect(found.has("missing-title")).toBe(false);
      expect(found.has("bad-canonical")).toBe(false);
      expect(found.get("duplicate-title")?.severity).toBe("error");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("--url with a hosting platform in front", () => {
  let server: Server;
  const requests: string[] = [];
  beforeAll(async () => {
    server = createServer((request, response) => {
      requests.push(`${request.headers["user-agent"]} ${request.url}`);
      if (request.headers["user-agent"] === BINGBOT) return response.writeHead(403).end();
      if (request.url !== "/") return response.writeHead(404).end();
      return response
        .writeHead(200, { "content-type": "text/html" })
        .end('<head></head><body><div hidden><title>Streamed</title><meta name="description" content="x"></div></body>');
    });
    await new Promise<void>((done) => server.listen(4818, "localhost", done));
  });
  afterAll(() => void server.close());

  // The server lives in this process, so the CLI has to run without blocking it.
  it("asks again as itself when Bingbot is refused, and reads streamed metadata", async () => {
    const child = start(broken, [CLI, "--json", "--url", "http://localhost:4818"]);
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
    await new Promise((done) => child.once("close", done));
    const result = JSON.parse(output) as ReturnType<typeof report>;
    expect(result.findings.map(({ rule }) => rule)).toEqual(["broken-og-image"]);
    expect(result.notes[0]).toContain("refused the Bingbot user agent");
    expect(requests.length).toBeGreaterThan(2);
  });
});

describe("the server process", () => {
  it.each([
    ["success", fixed, 0],
    ["found errors", broken, 1],
  ])("is gone after %s", (_, dir, code) => {
    expect(cli(dir).status).toBe(code);
    expect(runningServers()).toEqual([]);
  });

  it.each([
    ["SIGINT", 130],
    ["SIGTERM", 143],
  ] as const)("is gone after %s", async (signal, code) => {
    const child = start(broken, [CLI]);
    const exit = new Promise<number | null>((done) => child.once("exit", done));
    await waitFor(() => runningServers().length > 0);
    child.kill(signal);
    expect(await exit).toBe(code);
    await waitFor(() => runningServers().length === 0, 5000);
  });
});
