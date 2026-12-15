import type { Metadata } from "next";

// noindex is correct here: a cart is private and is not in the sitemap.
export const metadata: Metadata = {
  title: "Your cart | Fern & Clay",
  robots: { index: false },
};

export default function CartPage() {
  return (
    <main>
      <h1>Your cart</h1>
      <p>Your cart is empty.</p>
    </main>
  );
}
