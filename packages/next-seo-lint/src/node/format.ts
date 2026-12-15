import { plural } from "../core/text.js";
import type { Finding, Fix } from "../core/types.js";
import type { Report } from "./lint.js";

const MAX_PAGES = 5;
const MAX_CODE_LINES = 40;

type Style = "bold" | "dim" | "red" | "yellow" | "green" | "cyan" | "redBadge" | "yellowBadge";

const CODES: Record<Style, [string, string]> = {
  bold: ["1", "22"],
  dim: ["2", "22"],
  red: ["31", "39"],
  yellow: ["33", "39"],
  green: ["32", "39"],
  cyan: ["36", "39"],
  redBadge: ["41;97", "49;39"],
  yellowBadge: ["43;30", "49;39"],
};

/** Page content ends up in the report, so control characters must not reach the terminal. */
// eslint-disable-next-line no-control-regex
const clean = (text: string) => text.replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, "");

export function formatReport(report: Report, color: boolean): string {
  const style = (name: Style, text: string) => (color ? `\u001B[${CODES[name][0]}m${text}\u001B[${CODES[name][1]}m` : text);
  const lines: string[] = [];
  const { summary } = report;

  for (const finding of report.findings) lines.push(...formatFinding(finding, style), "");

  const where = { server: "your build", files: "the built HTML files", url: report.target }[report.mode];
  lines.push(`${style("bold", plural(summary.pagesChecked, "page"))} checked in ${where}`);
  for (const { reason, paths } of report.skipped) {
    const shown = paths.slice(0, 3).map(clean).join(", ");
    const more = paths.length > 3 ? `, and ${paths.length - 3} more` : "";
    lines.push(style("dim", `${plural(paths.length, "page")} skipped, ${clean(reason)}: ${shown}${more}`));
  }
  if (report.routesNotChecked.length > 0) {
    const reason = report.mode === "files" ? "they need a running server" : "no link or sitemap entry leads to them";
    lines.push(
      style("yellow", `${plural(report.routesNotChecked.length, "route")} not checked, because ${reason}: ${report.routesNotChecked.map(clean).join(", ")}`),
    );
  }
  for (const note of report.notes) lines.push(style("yellow", `Note: ${clean(note)}`));

  const { errors, warnings } = summary;
  lines.push(
    errors + warnings === 0
      ? style("green", "No problems found")
      : `${style(errors > 0 ? "red" : "green", plural(errors, "error"))}, ${style(warnings > 0 ? "yellow" : "green", plural(warnings, "warning"))}`,
  );
  return `${lines.join("\n")}\n`;
}

function formatFinding(finding: Finding, style: (name: Style, text: string) => string): string[] {
  const error = finding.severity === "error";
  const badge = error ? style("redBadge", " ERROR ") : style("yellowBadge", " WARNING ");
  const lines = [`${badge} ${style("bold", clean(finding.message))}  ${style("dim", finding.rule)}`, `  ${clean(finding.why)}`, ""];

  for (const { path, file, detail } of finding.pages.slice(0, MAX_PAGES)) {
    lines.push(`  ${style("cyan", clean(path))}${file ? `  ${style("dim", clean(file))}` : ""}`);
    if (detail) lines.push(`    ${style("dim", clean(detail))}`);
  }
  if (finding.pages.length > MAX_PAGES) {
    lines.push(style("dim", `  and ${finding.pages.length - MAX_PAGES} more (see them all with --json)`));
  }

  const [fix, ...others] = finding.fixes;
  if (fix) lines.push("", ...formatFix(fix, style));
  if (others.length > 0) {
    const files = others.flatMap(({ file }) => (file ? [file] : []));
    const named = files.slice(0, 3).map(clean).join(", ");
    const rest = files.length > 3 ? ` and ${files.length - 3} more` : "";
    lines.push(
      style("dim", files.length > 0 ? `  Do the same in ${named}${rest}. --json has the code for each.` : `  --json has the code for ${plural(others.length, "more page")}.`),
    );
  }
  lines.push("", `  ${style("dim", finding.docs)}`);
  return lines;
}

function formatFix(fix: Fix, style: (name: Style, text: string) => string): string[] {
  const code = clean(fix.code).split("\n");
  const shown = code.slice(0, MAX_CODE_LINES).map((line) => {
    if (fix.language !== "diff") return line;
    return line.startsWith("-") ? style("red", line) : style("green", line);
  });
  return [
    `  ${style("bold", "Fix")}${fix.file ? ` in ${clean(fix.file)}` : ""}`,
    ...shown.map((line) => `  ${style("dim", "│")} ${line}`.trimEnd()),
    ...(code.length > MAX_CODE_LINES ? [style("dim", `  │ … ${code.length - MAX_CODE_LINES} more lines in --json`)] : []),
    ...(fix.note ? clean(fix.note).split("\n").map((line) => `  ${line}`) : []),
  ];
}
