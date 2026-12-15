import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { rules, SITE_URL } from "next-seo-lint/core";
import { CodeBlock } from "@/components/code-block";
import { Command } from "@/components/command";
import { Severity } from "@/components/severity";
import { ruleContent } from "@/content/rules";
import { pageMetadata } from "@/lib/metadata";

interface Props {
  params: Promise<{ id: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return rules.map(({ id }) => ({ id }));
}

const findRule = (id: string) => rules.find((rule) => rule.id === id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const rule = findRule((await params).id);
  if (!rule) return {};
  return pageMetadata(`/rules/${rule.id}`, `${rule.title} in Next.js: how to fix it`, `${rule.catches} See why it matters and the Next.js code that fixes it.`);
}

export default async function RulePage({ params }: Props) {
  const rule = findRule((await params).id);
  if (!rule) notFound();
  const content = ruleContent[rule.id];
  const index = rules.indexOf(rule);
  const next = rules[(index + 1) % rules.length];

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Rules", item: `${SITE_URL}/rules` },
      { "@type": "ListItem", position: 2, name: rule.title },
    ],
  };

  return (
    <article className="pt-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }}
      />
      <Link href="/rules" className="link">
        All rules
      </Link>
      <h1 className="mt-6 max-w-[22ch] text-4xl sm:text-5xl">{rule.title}</h1>
      <p className="mt-4">
        <Severity level={rule.severity} /> <span className="font-mono text-muted">{rule.id}</span>
      </p>
      <div className="mt-6 max-w-[65ch] space-y-4 text-lg">
        <p>{content.explain}</p>
      </div>

      <dl className="mt-8 max-w-[65ch] space-y-5">
        <div>
          <dt className="font-bold">What it catches</dt>
          <dd>{rule.catches}</dd>
        </div>
        <div>
          <dt className="font-bold">Why it matters</dt>
          <dd>{rule.why}</dd>
        </div>
      </dl>

      <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section className="min-w-0">
          <h2 className="mb-3 text-2xl">The mistake</h2>
          <CodeBlock {...content.bad} tone="bad" />
        </section>
        <section className="min-w-0">
          <h2 className="mb-3 text-2xl">The fix</h2>
          <CodeBlock {...content.fixed} tone="fixed" />
        </section>
      </div>
      {content.afterFix && <p className="mt-6 max-w-[65ch]">{content.afterFix}</p>}

      <section className="mt-14 max-w-[65ch]">
        <h2 className="text-2xl">Check it yourself</h2>
        <p className="mt-3 mb-4">{content.check.text}</p>
        {content.check.command && <Command>{content.check.command}</Command>}
        <p className="mt-6 mb-4">
          Or check every page at once, after <code className="code">next build</code>:
        </p>
        <Command>npx next-seo-lint</Command>
      </section>

      <section className="mt-14 max-w-[65ch]">
        <h2 className="text-2xl">Official source</h2>
        <ul className="mt-3 space-y-2">
          {rule.sources.map(({ label, url }) => (
            <li key={url}>
              <a href={url} className="link">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      {next && (
        <p className="mt-14 border-t border-line pt-6">
          Next rule:{" "}
          <Link href={`/rules/${next.id}`} className="link font-bold">
            {next.title}
          </Link>
        </p>
      )}
    </article>
  );
}
