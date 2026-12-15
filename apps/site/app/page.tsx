import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { Command } from "@/components/command";
import { Report } from "@/components/report";
import { RuleList } from "@/components/rule-list";
import { Terminal } from "@/components/terminal";
import { ruleContent } from "@/content/rules";
import reports from "@/generated/reports.json";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "/",
  "next-seo-lint: catch SEO mistakes in Next.js before you deploy",
  "One command that finds broken titles, canonicals, sitemaps, robots.txt rules and structured data in your Next.js build, and gives you the code to fix them.",
);

export default function HomePage() {
  return (
    <>
      <section className="grid grid-cols-1 items-center gap-x-14 gap-y-10 pt-14 pb-20 sm:pt-20 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h1 className="max-w-[16ch] text-[clamp(2.25rem,5.4vw,3.9rem)] leading-[1.04] tracking-[-0.03em]">
            Your build passes. Google still can’t see the page.
          </h1>
          <p className="mt-6 max-w-[52ch] text-xl leading-relaxed">
            A leftover noindex, a canonical that points to localhost, a sitemap full of dead links: none of them fail{" "}
            <code className="code">next build</code>. This command finds them, names the file and gives you the code to paste.
          </p>
          <div className="mt-8">
            <Command>npx next-seo-lint</Command>
          </div>
          <p className="mt-3 text-muted">Run it after next build. No account, no API key, nothing is sent anywhere.</p>
        </div>
        <div className="min-w-0">
          <CodeBlock {...ruleContent["bad-canonical"].bad} tone="bad" />
          <p className="mt-4">
            This line is valid TypeScript. It also asks Google to show an address that only works on your computer.{" "}
            <Link href="/rules/bad-canonical" className="link">
              See the fix
            </Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="output" className="pb-20">
        <h2 id="output" className="text-2xl sm:text-3xl">
          One shop, before and after
        </h2>
        <p className="mt-3 mb-6 max-w-[65ch]">
          This is what the command prints for our example shop, created when this site was built. The shop has every mistake
          the tool knows.
        </p>
        <Report
          before={<Terminal command="npx next-seo-lint" output={reports.before} />}
          after={<Terminal command="npx next-seo-lint" output={reports.after} />}
        />
      </section>

      <section aria-labelledby="checks" className="pb-20">
        <h2 id="checks" className="text-2xl sm:text-3xl">
          What it checks
        </h2>
        <p className="mt-3 mb-10 max-w-[65ch]">
          Every rule comes from official documentation and is explained on its own page, with code you can use even if you never
          install the tool.
        </p>
        <RuleList />
      </section>

      <section aria-labelledby="limits" className="grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-2">
        <div>
          <h2 id="limits" className="text-2xl sm:text-3xl">
            What it leaves out
          </h2>
          <p className="mt-3 max-w-[60ch]">
            There is no score, no advice on keywords or title length, and no promise about rankings. If a check cannot be
            certain, it is a warning or it is not in the tool.
          </p>
        </div>
        <div>
          <h2 className="text-2xl sm:text-3xl">Keep it fixed</h2>
          <p className="mt-3 mb-5 max-w-[60ch]">
            Add the check to every pull request. The command shows what it will change and never overwrites a file.{" "}
            <Link href="/docs#ci" className="link">
              Read about CI
            </Link>
          </p>
          <Command>npx next-seo-lint init</Command>
        </div>
      </section>
    </>
  );
}
