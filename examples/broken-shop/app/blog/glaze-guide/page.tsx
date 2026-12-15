import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "A short guide to our glazes | Fern & Clay",
  description: "What oat, charcoal and celadon glazes are made of, and how each one ages.",
  // Bug (bad-canonical): a development address was left in.
  alternates: { canonical: "http://localhost:3000/blog/glaze-guide" },
  // Bug (broken-og-image): this file does not exist.
  openGraph: { title: "A short guide to our glazes", images: ["/blog/glazes.png"] },
};

export default function GlazeGuidePage() {
  return (
    <main>
      <h1>A short guide to our glazes</h1>
      <p>Oat is a tin glaze with iron specks. Charcoal is matte and hides knife marks.</p>
    </main>
  );
}
