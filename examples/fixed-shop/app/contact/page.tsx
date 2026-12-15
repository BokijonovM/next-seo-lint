import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact the studio | Fern & Clay",
  description: "Email the studio or visit us on Saturdays from ten to four.",
  alternates: { canonical: "/contact" },
  openGraph: { title: "Contact the studio", images: ["/og.png"] },
};

export default function ContactPage() {
  return (
    <main>
      <h1>Contact the studio</h1>
      <p>Write to hello@fernandclay.example, or visit on Saturdays from ten to four.</p>
    </main>
  );
}
