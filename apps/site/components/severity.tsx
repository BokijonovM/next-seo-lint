import type { Severity as Level } from "next-seo-lint/core";

/** Says "error" or "warning" in words, so the color is never the only sign. */
export function Severity({ level }: { level: Level }) {
  return <span className={`font-bold ${level === "error" ? "text-error" : "text-warning"}`}>{level === "error" ? "Error" : "Warning"}</span>;
}
