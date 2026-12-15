import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Seconds sale | Fern & Clay",
  description: "Pieces with small glaze flaws at up to half price, restocked every month.",
  alternates: { canonical: "/sale" },
  openGraph: { title: "Seconds sale", images: ["/og.png"] },
};

export default function SalePage() {
  return (
    <main>
      <h1>Seconds sale</h1>
      <p>Small flaws, full strength. New pieces on the first Friday of each month.</p>
    </main>
  );
}
