import type { Metadata } from "next";
import Link from "next/link";
import { products } from "@/lib/products";

export const metadata: Metadata = {
  title: "All pottery | Fern & Clay",
  description: "Every mug and bowl we make, thrown by hand and fired in our own kiln.",
  alternates: { canonical: "/products" },
  openGraph: { title: "All pottery", images: ["/og.png"] },
};

export default function ProductsPage() {
  return (
    <main>
      <h1>All pottery</h1>
      <ul>
        {products.map((product) => (
          <li key={product.slug}>
            <Link href={`/products/${product.slug}`}>{product.name}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
