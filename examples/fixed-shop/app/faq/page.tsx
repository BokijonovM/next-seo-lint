import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Questions and answers | Fern & Clay",
  description: "Can it go in the dishwasher? Will the glaze fade? Short answers to common questions.",
  alternates: { canonical: "/faq" },
  openGraph: { title: "Questions and answers", images: ["/og.png"] },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://fernandclay.example" },
    { "@type": "ListItem", position: 2, name: "Questions and answers" },
  ],
};

export default function FaqPage() {
  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <h1>Questions and answers</h1>
      <h2>Can it go in the dishwasher?</h2>
      <p>Yes. Every glaze we use is fired to 1240 degrees.</p>
    </main>
  );
}
