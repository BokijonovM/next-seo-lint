#!/usr/bin/env node
import { parseArgs } from "node:util";
import { version } from "../package.json";
import { SITE_URL } from "./core/constants.js";
import { readConfig } from "./node/config.js";
import { messageOf, UserError } from "./node/errors.js";
import { formatReport } from "./node/format.js";
import { init } from "./node/init.js";
import { lintBuild, lintUrl } from "./node/lint.js";

const HELP = `next-seo-lint ${version}
Catches SEO mistakes in your Next.js site before you deploy.

Usage
  npx next-seo-lint              check the current build (run \`next build\` first)
  npx next-seo-lint --url <url>  check a site that is already running
  npx next-seo-lint init         add an npm script and a GitHub Actions workflow

Options
  --json             print the report as JSON, with a fix for every file
  --max-pages <n>    check at most this many pages (default 200)
  --ignore <rule>    turn a rule off; can be used more than once
  --yes              init only: write the files without asking
  --help, --version

Exit codes: 0 no errors, 1 errors found, 2 the check could not run
Docs: ${SITE_URL}/docs
`;

async function main(): Promise<{ code: number; output: string }> {
  const { values, positionals } = parseArguments();
  if (values.help) return { code: 0, output: HELP };
  if (values.version) return { code: 0, output: `${version}\n` };

  const [command, ...extra] = positionals;
  if (command === "init" && extra.length === 0) return init(process.cwd(), { version, yes: values.yes });
  if (command !== undefined) throw new UserError(`Unknown command "${positionals.join(" ")}". See --help.`);

  const maxPages = Number(values["max-pages"]);
  if (!Number.isInteger(maxPages) || maxPages < 1) throw new UserError("--max-pages must be a whole number above 0.");

  const options = {
    version,
    maxPages,
    config: readConfig(process.cwd(), values.ignore),
    progress: (message: string) => {
      if (process.stderr.isTTY && !values.json) process.stderr.write(`${message}…\n`);
    },
  };
  const report = values.url === undefined ? await lintBuild(process.cwd(), options) : await lintUrl(values.url, options);
  const color = useColor();
  return {
    code: report.summary.errors > 0 ? 1 : 0,
    output: values.json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report, color),
  };
}

function parseArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        url: { type: "string" },
        json: { type: "boolean", default: false },
        "max-pages": { type: "string", default: "200" },
        ignore: { type: "string", multiple: true, default: [] },
        yes: { type: "boolean", short: "y", default: false },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", short: "v", default: false },
      },
    });
  } catch (error) {
    throw new UserError(`${messageOf(error)}\nSee --help.`);
  }
}

function useColor(): boolean {
  if (process.env["NO_COLOR"]) return false;
  if (process.env["FORCE_COLOR"] && process.env["FORCE_COLOR"] !== "0") return true;
  return process.stdout.isTTY === true;
}

// Ending the process runs the "exit" handler in server.ts, which stops the Next.js server.
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]] as const) {
  process.on(signal, () => process.exit(code));
}

main().then(
  // Exit only after everything is written: a pipe can still be reading a long report.
  ({ code, output }) => process.stdout.write(output, () => process.exit(code)),
  (error: unknown) => {
    const text = error instanceof UserError ? error.message : `Unexpected error: ${error instanceof Error ? error.stack : String(error)}`;
    process.stderr.write(`next-seo-lint: ${text}\n`, () => process.exit(2));
  },
);
