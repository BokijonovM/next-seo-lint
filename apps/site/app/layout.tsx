import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from "next/font/google";
import Link from "next/link";
import { REPO_URL, SITE_URL } from "next-seo-lint/core";
import type { ReactNode } from "react";
import "./globals.css";

const text = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-text", display: "swap", adjustFontFallback: false });
const code = Atkinson_Hyperlegible_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "next-seo-lint",
};

const PAGES = [
  { href: "/rules", label: "Rules" },
  { href: "/playground", label: "Playground" },
  { href: "/docs", label: "Docs" },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${code.variable}`}>
      <body className="font-sans">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:bg-surface focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap items-baseline gap-x-8 gap-y-1 px-5 py-4 sm:px-8">
            <Link href="/" className="mr-auto font-mono text-lg font-bold">
              next-seo-lint
            </Link>
            <nav aria-label="Main" className="-mx-2 flex">
              {PAGES.map(({ href, label }) => (
                <Link key={href} href={href} className="px-2 py-2 underline-offset-4 hover:underline">
                  {label}
                </Link>
              ))}
              <a href={REPO_URL} className="px-2 py-2 underline-offset-4 hover:underline">
                GitHub
              </a>
            </nav>
          </div>
        </header>
        <main id="content" className="mx-auto max-w-6xl px-5 sm:px-8">
          {children}
        </main>
        <footer className="mt-24 border-t border-line">
          <p className="mx-auto max-w-6xl px-5 py-8 text-base text-muted sm:px-8">
            Free and open source under the MIT license. Not affiliated with Vercel, Google or the{" "}
            <span className="font-mono">next-seo</span> package.
          </p>
        </footer>
      </body>
    </html>
  );
}
