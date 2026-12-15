import { Playground } from "@/components/playground";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "/playground",
  "Check a page's HTML for SEO mistakes | next-seo-lint",
  "Paste the HTML of one page and see its SEO mistakes with Next.js code to fix them. The check runs in your browser and nothing is uploaded.",
);

export default function PlaygroundPage() {
  return (
    <div className="pt-14">
      <h1 className="text-4xl sm:text-5xl">Playground</h1>
      <p className="mt-5 mb-12 max-w-[62ch] text-xl leading-relaxed">
        Paste the HTML of one page and see what is wrong with it. It starts with an example that has several mistakes.
      </p>
      <Playground />
    </div>
  );
}
