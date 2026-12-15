import { RuleList } from "@/components/rule-list";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "/rules",
  "SEO rules for Next.js, with fixes | next-seo-lint",
  "The 12 SEO mistakes that next-seo-lint finds in Next.js sites: what each one is, why it matters, and the code that fixes it.",
);

export default function RulesPage() {
  return (
    <div className="pt-14">
      <h1 className="text-4xl sm:text-5xl">Rules</h1>
      <p className="mt-5 mb-12 max-w-[62ch] text-xl leading-relaxed">
        Twelve mistakes that a Next.js build does not tell you about. Each page shows the wrong code, the fixed code and the
        official source.
      </p>
      <RuleList />
    </div>
  );
}
