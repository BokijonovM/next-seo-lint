import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { products } from "@/lib/products";

// Rendered on request with slow metadata. Next.js streams this title into <body> for normal
// browsers, so a checker that does not ask as an HTML-limited bot reports it as missing.
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  await new Promise((resolve) => setTimeout(resolve, 300));
  return {
    title: "Search our pottery | Fern & Clay",
    description: "Search every mug, bowl and plate we make, with live stock for each piece.",
    alternates: { canonical: "/search" },
    openGraph: { title: "Search our pottery", images: ["/og.png"] },
  };
}

async function Stock() {
  await connection();
  return <p>{products.length} pieces in stock.</p>;
}

export default function SearchPage() {
  return (
    <main>
      <h1>Search our pottery</h1>
      <Suspense fallback={<p>Checking stock…</p>}>
        <Stock />
      </Suspense>
    </main>
  );
}
