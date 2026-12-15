import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Fern & Clay: handmade stoneware",
  description: "Handmade stoneware mugs and bowls, thrown and fired in a small studio.",
  alternates: { canonical: "/" },
  openGraph: { title: "Fern & Clay", images: ["/og.png"] },
};

export default function HomePage() {
  return (
    <main>
      <h1>Handmade stoneware for every day</h1>
      <p>We throw, glaze and fire every piece in one small studio.</p>
      <Link href="/products">See all pottery</Link>
    </main>
  );
}
