import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: "/cart" },
      // Blocking a training bot is the owner's choice and does not hide the site from AI search.
      { userAgent: "GPTBot", disallow: "/" },
    ],
    sitemap: "https://fernandclay.example/sitemap.xml",
  };
}
