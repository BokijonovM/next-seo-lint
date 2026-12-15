import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Report } from "../../src/node/lint.js";

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const CLI = join(packageDir, "dist/cli.mjs");
export const example = (name: string) => resolve(packageDir, "../../examples", name);
export const fixture = (name: string) => join(packageDir, "test/fixtures", name);

// Every Node.js process that the tests start writes its id to this file.
const pidFile = join(mkdtempSync(join(tmpdir(), "seo-lint-pids-")), "pids");
const recorder = join(packageDir, "test/e2e/record-pid.cjs");
export const env: NodeJS.ProcessEnv = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  NO_COLOR: "1",
  SEO_LINT_TEST_PIDS: pidFile,
  NODE_OPTIONS: `--require ${JSON.stringify(recorder)}`,
};

export const nextBin = (dir: string) =>
  join(dirname(createRequire(join(dir, "package.json")).resolve("next/package.json")), "dist/bin/next");

export function build(dir: string): void {
  if (!existsSync(CLI)) throw new Error("Run `pnpm build:cli` first.");
  execFileSync(process.execPath, [nextBin(dir), "build"], { cwd: dir, env, stdio: "pipe" });
}

export function cli(dir: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, env, encoding: "utf8" });
  return { status, stdout, stderr };
}

export function report(dir: string, ...args: string[]): Report {
  const { stdout, stderr } = cli(dir, "--json", ...args);
  if (!stdout) throw new Error(stderr);
  return JSON.parse(stdout) as Report;
}

export function start(dir: string, command: string[]) {
  return spawn(process.execPath, command, { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
}

/** Process ids of the `next start` processes that the tests caused and that still run. */
export function runningServers(): number[] {
  const lines = existsSync(pidFile) ? readFileSync(pidFile, "utf8").trim().split("\n") : [];
  return lines
    .filter((line) => line.includes("dist/bin/next start"))
    .map((line) => Number(line.split(" ")[0]))
    .filter((pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    });
}

export async function waitFor(check: () => boolean | Promise<boolean>, timeout = 20_000): Promise<void> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error("Timed out");
}
