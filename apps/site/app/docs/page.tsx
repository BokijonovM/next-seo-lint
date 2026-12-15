import Link from "next/link";
import type { ReactNode } from "react";
import { REPO_URL } from "next-seo-lint/core";
import { CodeBlock } from "@/components/code-block";
import { Command } from "@/components/command";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "/docs",
  "Install and set up next-seo-lint | Docs",
  "How to run next-seo-lint, add it to GitHub Actions, turn rules off, read the JSON report, and what the tool cannot check.",
);

const SECTIONS = [
  ["run", "Run it"],
  ["ci", "Set up CI"],
  ["config", "Configure it"],
  ["json", "JSON and AI agents"],
  ["how", "How it reads pages"],
  ["limits", "Limits"],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-8 space-y-4">
      <h2 id={`${id}-title`} className="text-2xl sm:text-3xl">
        {SECTIONS.find(([key]) => key === id)?.[1]}
      </h2>
      {children}
    </section>
  );
}

const OPTIONS = [
  ["--url <url>", "Check a site that is already running or deployed, instead of the current build."],
  ["--json", "Print the report as JSON."],
  ["--max-pages <n>", "Check at most this many pages. The default is 200."],
  ["--ignore <rule>", "Turn a rule off. You can use it more than once."],
];

const EXIT_CODES = [
  ["0", "No errors. There may be warnings."],
  ["1", "At least one error was found."],
  ["2", "The check could not run, for example because there is no build."],
];

function Definitions({ items }: { items: string[][] }) {
  return (
    <dl className="border-t border-line">
      {items.map(([term, text]) => (
        <div key={term} className="grid grid-cols-1 gap-x-6 border-b border-line py-3 sm:grid-cols-[11rem_1fr]">
          <dt className="font-mono text-base">{term}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function DocsPage() {
  return (
    <div className="grid grid-cols-1 gap-x-16 pt-14 lg:grid-cols-[12rem_minmax(0,44rem)]">
      <h1 className="text-4xl sm:text-5xl lg:col-span-2">Docs</h1>
      <nav aria-label="On this page" className="mt-8 lg:sticky lg:top-8 lg:mt-12 lg:self-start">
        <ul className="flex flex-wrap gap-x-5 lg:block">
          {SECTIONS.map(([id, title]) => (
            <li key={id}>
              <a href={`#${id}`} className="link inline-block py-1.5">
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-12 space-y-16">
        <Section id="run">
          <p>You need Node.js 20.9 or newer and a Next.js project. Build it first, then run the check in the same folder.</p>
          <Command>npx next build</Command>
          <Command>npx next-seo-lint</Command>
          <p>
            The tool starts your build on a free port of your own computer, reads the pages and stops the server again. It
            works with the App Router and the Pages Router.
          </p>
          <Definitions items={OPTIONS} />
          <h3 className="pt-4 text-xl">Exit codes</h3>
          <Definitions items={EXIT_CODES} />
        </Section>

        <Section id="ci">
          <p>
            This adds a <code className="code">seo</code> script to package.json and a GitHub Actions workflow that checks
            every pull request. It finds out which package manager you use, shows the changes and asks before it writes. A file
            that already exists is left alone.
          </p>
          <Command>npx next-seo-lint init</Command>
          <p>In a workflow that you already have, add one step after the build:</p>
          <CodeBlock
            file=".github/workflows/ci.yml"
            code={`- run: npm ci
- run: npm run build
- run: npx next-seo-lint`}
          />
          <p>
            The step fails when there are errors. Warnings are printed and let the step pass. If your build needs environment
            variables, set them for the check too, because it starts the same server.
          </p>
        </Section>

        <Section id="config">
          <p>
            The tool works without a config file. To change a rule or skip pages, create this file next to package.json:
          </p>
          <CodeBlock
            file="seo-lint.config.json"
            code={`{
  "rules": {
    "ai-search-blocked": "off",
    "missing-description": "error"
  },
  "ignorePaths": ["/admin/**"]
}`}
          />
          <p>
            A rule can be <code className="code">error</code>, <code className="code">warning</code> or{" "}
            <code className="code">off</code>. The ids are on the{" "}
            <Link href="/rules" className="link">
              rules page
            </Link>
            . In a path, <code className="code">*</code> matches one part and <code className="code">**</code> matches
            everything below it.
          </p>
        </Section>

        <Section id="json">
          <p>
            The JSON report has everything the normal output has: each finding with its pages, files, reason and code to paste.
            A coding agent can read it and apply the fixes.
          </p>
          <Command>npx next-seo-lint --json &gt; seo-report.json</Command>
          <p>
            Read every change before you keep it. Where the tool cannot know a value, such as a price, the code says{" "}
            <code className="code">TODO</code>.
          </p>
        </Section>

        <Section id="how">
          <p>
            Pages come from the build, your sitemap and the links between pages. Addresses on your real domain are opened on
            the local server instead, so a check of your build never requests your live site.
          </p>
          <p>
            Pages are requested as Bingbot. For dynamic pages, Next.js sends the title later and puts it in the body for normal
            browsers, but waits and puts it in the head for crawlers such as Bingbot. Without this, the tool would report titles
            that are not missing.
          </p>
          <p>
            If the server cannot start, or your site uses <code className="code">output: &quot;export&quot;</code>, the tool
            reads the HTML files from the build. It then lists the routes that it could not check.
          </p>
        </Section>

        <Section id="limits">
          <ul className="list-disc space-y-2 pl-5">
            <li>It reads the HTML that the server sends. Anything that only appears after JavaScript runs is not seen.</li>
            <li>Dynamic pages are found through your sitemap and links. A page that neither mentions is not checked.</li>
            <li>Pages behind a login are not checked.</li>
            <li>Links and images on other domains are not opened during a check of your build.</li>
            <li>When it reads files instead of a running server, it cannot see headers or redirects.</li>
            <li>Compressed sitemaps (.xml.gz) are not read.</li>
            <li>It does not predict rankings, and passing it does not mean that Google will index a page.</li>
          </ul>
          <p>
            Found a false alarm? That is a bug.{" "}
            <a href={`${REPO_URL}/issues`} className="link">
              Report it on GitHub
            </a>
            .
          </p>
        </Section>
      </div>
    </div>
  );
}
