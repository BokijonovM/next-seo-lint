import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://fernandclay.example"),
  // Bug (canonical-all-home): every page that sets no canonical of its own inherits the homepage.
  alternates: { canonical: "/" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/">Fern &amp; Clay</Link>
          <Link href="/products">Pottery</Link>
          <Link href="/search">Search</Link>
          <Link href="/about">About</Link>
          <Link href="/shipping">Shipping</Link>
          <Link href="/blog/glaze-guide">Glaze guide</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/cart">Cart</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
