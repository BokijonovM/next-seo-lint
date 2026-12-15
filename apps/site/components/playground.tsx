"use client";

import { analyze, extractPage, type Finding, rules, singlePageSite } from "next-seo-lint/core";
import Link from "next/link";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { CodeBlock } from "@/components/code-block";
import { Severity } from "@/components/severity";
import { EXAMPLE } from "@/content/playground-example";

const SITE_RULES = rules.filter(({ scope }) => scope === "site");

const ORIGIN = "https://your-domain.com";

/** The page's path on its site. The HTML names it only in the canonical, where the domain may be wrong. */
function pathOf(canonical: string | undefined): string {
  try {
    return new URL(canonical || "/", ORIGIN).pathname;
  } catch {
    return "/";
  }
}

function check(html: string): Finding[] {
  const page = extractPage(html, { path: "/" });
  return analyze(singlePageSite({ ...page, path: pathOf(page.canonicals[0]) }, ORIGIN), {});
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function summary(findings: Finding[]): string {
  if (findings.length === 0) return "No problems found in this page.";
  const errors = findings.filter(({ severity }) => severity === "error").length;
  return [errors && plural(errors, "error"), findings.length - errors && plural(findings.length - errors, "warning")]
    .filter(Boolean)
    .join(" and ");
}

export function Playground() {
  const id = useId();
  const [html, setHtml] = useState(EXAMPLE);
  const deferred = useDeferredValue(html);
  const empty = deferred.trim() === "";
  const findings = useMemo(() => (empty ? [] : check(deferred)), [deferred, empty]);

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-2">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <label htmlFor={id} className="mr-auto text-2xl font-bold tracking-tight">
            Page HTML
          </label>
          <button type="button" className="link py-1" onClick={() => setHtml(EXAMPLE)}>
            Load example
          </button>
          <button type="button" className="link py-1" onClick={() => setHtml("")}>
            Clear
          </button>
        </div>
        <textarea
          id={id}
          value={html}
          onChange={(event) => setHtml(event.target.value)}
          aria-describedby={`${id}-hint`}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          className="block h-80 w-full resize-y border border-line bg-surface p-4 font-mono text-base leading-6 lg:h-[36rem] lg:text-[0.9rem]"
        />
        <p id={`${id}-hint`} className="mt-3 text-muted">
          Open your page, choose View page source in the browser, then copy everything and paste it here. Nothing is
          uploaded: the check runs in your browser.
        </p>
      </div>

      <section aria-labelledby={`${id}-result`} className="min-w-0">
        <h2 id={`${id}-result`} className="mb-3 text-2xl tracking-tight" aria-live="polite">
          {empty ? "Paste a page to check it" : summary(findings)}
        </h2>
        <ul className="space-y-10">
          {findings.map((finding) => (
            <li key={`${finding.rule} ${finding.message}`} className="border-t border-line pt-4">
              <p>
                <Severity level={finding.severity} />{" "}
                <Link href={`/rules/${finding.rule}`} className="link font-mono text-base">
                  {finding.rule}
                </Link>
              </p>
              <h3 className="mt-1 text-xl">{finding.message}</h3>
              <p className="mt-1">{finding.why}</p>
              {finding.pages.flatMap(({ detail }) =>
                detail ? (
                  <p key={detail} className="mt-2 font-mono text-sm break-all whitespace-pre-wrap text-muted">
                    {detail}
                  </p>
                ) : (
                  []
                ),
              )}
              {finding.fixes.map((fix) => (
                <div key={fix.code} className="mt-4 space-y-2">
                  <CodeBlock file={fix.file ?? "Paste this in your page file"} code={fix.code} tone="fixed" />
                  {fix.note && <p className="text-base whitespace-pre-line text-muted">{fix.note}</p>}
                </div>
              ))}
            </li>
          ))}
        </ul>

        <div className="mt-12 border-t border-line pt-5">
          <h3 className="text-lg">Not checked here</h3>
          <p className="mt-1">
            {SITE_RULES.length} rules need your whole site: the sitemap, robots.txt or other pages. Run{" "}
            <code className="code">npx next-seo-lint</code> in your project for those.
          </p>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            {SITE_RULES.map(({ id: rule }) => (
              <li key={rule}>
                <Link href={`/rules/${rule}`} className="link font-mono text-sm">
                  {rule}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
