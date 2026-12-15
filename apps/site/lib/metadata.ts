import type { Metadata } from "next";

/** Metadata for one page. Setting openGraph drops the image of the layout, so it is repeated here. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "next-seo-lint", type: "website", images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image" },
  };
}

const SHARE_IMAGE = { url: "/share.png", width: 1200, height: 630, alt: "next-seo-lint: catch SEO mistakes before you deploy" };
