// Runs the real CLI on both example shops. The homepage shows this output, so it can never be stale.
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const site = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(site, "../..");
const cli = join(root, "packages/next-seo-lint/dist/cli.mjs");

function run(shop, expectedCode) {
  const env = { ...process.env, FORCE_COLOR: "1" };
  delete env.NO_COLOR;
  const result = spawnSync(process.execPath, [cli], { cwd: join(root, "examples", shop), encoding: "utf8", env });
  if (result.status !== expectedCode) {
    throw new Error(`next-seo-lint ended with ${result.status} in ${shop}, expected ${expectedCode}.\n${result.stdout}${result.stderr}`);
  }
  return result.stdout.trimEnd();
}

const reports = { before: run("broken-shop", 1), after: run("fixed-shop", 0) };
mkdirSync(join(site, "generated"), { recursive: true });
writeFileSync(join(site, "generated/reports.json"), JSON.stringify(reports, null, 2));
console.log("Wrote generated/reports.json");
