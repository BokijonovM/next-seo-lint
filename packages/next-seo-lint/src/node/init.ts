import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { createInterface } from "node:readline/promises";
import { SITE_URL } from "../core/constants.js";
import { UserError } from "./errors.js";

type Manager = "npm" | "pnpm" | "yarn" | "yarn-classic" | "bun";

interface Change {
  file: string;
  /** What to show before writing. */
  preview: string;
  write: () => void;
}

interface Plan {
  changes: Change[];
  kept: string[];
}

interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  packageManager?: string;
}

const SCRIPT = "seo";
const WORKFLOW = ".github/workflows/seo-lint.yml";

export async function init(
  dir: string,
  { version, yes }: { version: string; yes: boolean },
): Promise<{ code: number; output: string }> {
  const plan = planInit(dir, version);
  const kept = plan.kept.map((line) => `${line}\n`).join("");
  if (plan.changes.length === 0) return { code: 0, output: `${kept}Nothing to change.\n` };

  const preview = plan.changes.map(({ file, preview: text }) => `${file}\n${text}\n`).join("\n");
  process.stdout.write(`${preview}\n${kept}`);

  if (!yes) {
    if (!process.stdin.isTTY) return { code: 0, output: "Nothing was written. To write these changes, run: npx next-seo-lint init --yes\n" };
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await prompt.question("Write these changes? (y/N) ");
    prompt.close();
    if (!/^y(es)?$/i.test(answer.trim())) return { code: 0, output: "Nothing was written.\n" };
  }
  for (const change of plan.changes) change.write();
  return {
    code: 0,
    output: `Done. The workflow runs on your next pull request.\nIf your build needs environment variables, add them to the build step in ${WORKFLOW}.\nDocs: ${SITE_URL}/docs#ci\n`,
  };
}

export function planInit(dir: string, version: string): Plan {
  const packagePath = join(dir, "package.json");
  if (!existsSync(packagePath)) {
    throw new UserError("No package.json found here. Run this command in the folder of your Next.js app.");
  }
  const text = readFileSync(packagePath, "utf8");
  let json: PackageJson;
  try {
    json = JSON.parse(text) as PackageJson;
  } catch {
    throw new UserError("package.json is not valid JSON.");
  }
  if (!json.dependencies?.["next"] && !json.devDependencies?.["next"]) {
    throw new UserError("This package.json does not list `next`. Run this command in the folder of your Next.js app.");
  }

  const root = findUp(dir, (folder) => existsSync(join(folder, ".git"))) ?? dir;
  const { manager, folder: lockFolder } = detectManager(dir, root);
  const installed = Boolean(json.dependencies?.["next-seo-lint"] ?? json.devDependencies?.["next-seo-lint"]);
  const command = installed ? "next-seo-lint" : `${RUNNERS[manager]} next-seo-lint@${version}`;
  const plan: Plan = { changes: [], kept: [] };

  const existing = json.scripts?.[SCRIPT];
  if (existing === undefined) {
    const updated = addScript(text, json, SCRIPT, command);
    plan.changes.push({
      file: "package.json",
      preview: `+ "${SCRIPT}": ${JSON.stringify(command)}   (in "scripts")`,
      write: () => writeFileSync(packagePath, updated),
    });
  } else {
    plan.kept.push(`package.json already has a "${SCRIPT}" script, so it stays as it is: ${existing}`);
  }
  const runsLint = existing === undefined || existing.includes("next-seo-lint");

  const workflowPath = join(root, WORKFLOW);
  const shown = toPosix(relative(dir, workflowPath));
  if (existsSync(workflowPath)) {
    plan.kept.push(`${shown} already exists, so it stays as it is.`);
  } else {
    const content = workflow({
      manager,
      folder: toPosix(relative(root, dir)),
      lockFolder: toPosix(relative(root, lockFolder)),
      nodeFile: [".nvmrc", ".node-version"].find((name) => existsSync(join(root, name))),
      hasBuild: json.scripts?.["build"] !== undefined,
      pnpmVersion: manager === "pnpm" ? pnpmVersion(lockFolder) : undefined,
      lint: runsLint ? `${manager === "yarn-classic" ? "yarn" : manager} run ${SCRIPT}` : command,
    });
    plan.changes.push({
      file: shown,
      preview: content.replace(/^/gm, "+ ").replace(/\+ $/, "").trimEnd(),
      write: () => {
        mkdirSync(dirname(workflowPath), { recursive: true });
        // "wx" fails instead of overwriting, even if the file was created a moment ago.
        writeFileSync(workflowPath, content, { flag: "wx" });
      },
    });
  }
  return plan;
}

const RUNNERS: Record<Manager, string> = {
  npm: "npx --yes",
  pnpm: "pnpm dlx",
  yarn: "yarn dlx",
  "yarn-classic": "npx --yes",
  bun: "bunx",
};

const LOCKFILES: [string, Manager][] = [
  ["pnpm-lock.yaml", "pnpm"],
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
  ["yarn.lock", "yarn"],
  ["package-lock.json", "npm"],
];

/** Looks from the app up to the repository root, because a monorepo has one lockfile at the top. */
function detectManager(dir: string, root: string): { manager: Manager; folder: string } {
  for (let folder = dir; ; folder = dirname(folder)) {
    const path = join(folder, "package.json");
    const field = existsSync(path) ? /"packageManager"\s*:\s*"(npm|pnpm|yarn|bun)@(\d+)/.exec(readFileSync(path, "utf8")) : null;
    if (field) {
      const [, name, major] = field;
      return { manager: name === "yarn" && major === "1" ? "yarn-classic" : (name as Manager), folder };
    }
    const lock = LOCKFILES.find(([file]) => existsSync(join(folder, file)));
    if (lock) {
      const classic = lock[1] === "yarn" && readFileSync(join(folder, lock[0]), "utf8").includes("# yarn lockfile v1");
      return { manager: classic ? "yarn-classic" : lock[1], folder };
    }
    if (folder === root || folder === dirname(folder)) return { manager: "npm", folder: dir };
  }
}

function pnpmVersion(folder: string): string | undefined {
  const manifest = join(folder, "package.json");
  // The setup action reads packageManager itself and refuses a second version.
  if (existsSync(manifest) && /"packageManager"\s*:\s*"pnpm@/.test(readFileSync(manifest, "utf8"))) return undefined;
  const lock = join(folder, "pnpm-lock.yaml");
  const format = existsSync(lock) ? /lockfileVersion:\s*'?(\d+)/.exec(readFileSync(lock, "utf8"))?.[1] : undefined;
  return format === "5" ? "7" : format === "6" ? "8" : "10";
}

interface WorkflowOptions {
  manager: Manager;
  folder: string;
  lockFolder: string;
  nodeFile: string | undefined;
  hasBuild: boolean;
  pnpmVersion: string | undefined;
  lint: string;
}

export function workflow(options: WorkflowOptions): string {
  const { manager, folder, lockFolder, nodeFile, hasBuild, lint } = options;
  const lockfile = { npm: "package-lock.json", pnpm: "pnpm-lock.yaml", yarn: "yarn.lock", "yarn-classic": "yarn.lock", bun: "" }[manager];
  const install = {
    npm: "npm ci",
    pnpm: "pnpm install --frozen-lockfile",
    yarn: "yarn install --immutable",
    "yarn-classic": "yarn install --frozen-lockfile",
    bun: "bun install --frozen-lockfile",
  }[manager];
  const name = manager === "yarn-classic" ? "yarn" : manager;
  const direct = { npm: "npx next build", pnpm: "pnpm next build", yarn: "yarn next build", "yarn-classic": "yarn next build", bun: "bunx next build" }[manager];
  // Corepack has to be on before setup-node looks for Yarn's cache folder, so modern Yarn has no cache.
  const cache = manager === "bun" || manager === "yarn" ? undefined : name;

  const lines = [
    "name: SEO",
    "",
    "on:",
    "  pull_request:",
    "  push:",
    "    branches: [main, master]",
    "",
    "permissions:",
    "  contents: read",
    "",
    "jobs:",
    "  seo-lint:",
    "    runs-on: ubuntu-latest",
    ...(folder ? ["    defaults:", "      run:", `        working-directory: ${folder}`] : []),
    "    steps:",
    "      - uses: actions/checkout@v7",
    ...(manager === "pnpm"
      ? [
          "      - uses: pnpm/action-setup@v6",
          ...(options.pnpmVersion
            ? ["        with:", `          version: ${options.pnpmVersion}`]
            : lockFolder
              ? ["        with:", `          package_json_file: ${lockFolder}/package.json`]
              : []),
        ]
      : []),
    ...(manager === "bun" ? ["      - uses: oven-sh/setup-bun@v2"] : []),
    "      - uses: actions/setup-node@v7",
    "        with:",
    nodeFile ? `          node-version-file: ${nodeFile}` : "          node-version: 24",
    ...(cache ? [`          cache: ${cache}`] : []),
    ...(cache && lockFolder ? [`          cache-dependency-path: ${lockFolder}/${lockfile}`] : []),
    ...(manager === "yarn" ? ["      - run: corepack enable"] : []),
    `      - run: ${install}`,
    `      - run: ${hasBuild ? `${name} run build` : direct}`,
    "        # If your build needs environment variables, add them here:",
    "        # env:",
    "        #   NEXT_PUBLIC_SITE_URL: https://example.com",
    `      - run: ${lint}`,
  ];
  return `${lines.join("\n")}\n`;
}

/** Adds a script without touching the rest of the file's formatting. */
export function addScript(text: string, json: PackageJson, name: string, command: string): string {
  const expected = { ...json, scripts: { ...json.scripts, [name]: command } };
  const edited = insertScript(text, name, command);
  if (edited !== null) {
    try {
      if (JSON.stringify(JSON.parse(edited)) === JSON.stringify(expected)) return edited;
    } catch {
      // Fall through and write the file again instead.
    }
  }
  const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? "  ";
  return JSON.stringify(expected, null, indent) + (text.endsWith("\n") ? "\n" : "");
}

function insertScript(text: string, name: string, command: string): string | null {
  const start = /^([ \t]*)"scripts"\s*:\s*\{/m.exec(text);
  if (!start) return null;
  const open = start.index + start[0].length;
  let quoted = false;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === '"') quoted = !quoted;
    else if (text[i] === "}" && !quoted) {
      const body = text.slice(open, i);
      const last = /\n([ \t]+)"[^\n]*(\r?\n)[ \t]*$/.exec(body);
      if (!last) return null;
      const entries = body.trimEnd();
      const line = `${JSON.stringify(name)}: ${JSON.stringify(command)}`;
      return `${text.slice(0, open)}${entries},${last[2]}${last[1]}${line}${body.slice(entries.length)}${text.slice(i)}`;
    }
  }
  return null;
}

function findUp(start: string, matches: (folder: string) => boolean): string | null {
  for (let folder = start; ; folder = dirname(folder)) {
    if (matches(folder)) return folder;
    if (folder === dirname(folder)) return null;
  }
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}
