import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "A short guide to our glazes | Fern & Clay",
  description: "What oat, charcoal and celadon glazes are made of, and how each one ages.",
  alternates: { canonical: "/blog/glaze-guide" },
  openGraph: { title: "A short guide to our glazes", images: ["/og.png"] },
};

export default function GlazeGuidePage() {
  return (
    <main>
      <h1>A short guide to our glazes</h1>
      <p>Oat is a tin glaze with iron specks. Charcoal is matte and hides knife marks.</p>
    </main>
  );
}
