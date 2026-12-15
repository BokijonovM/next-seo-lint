import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Bug (robots-blocks-pages): the product pages in the sitemap start with /products/.
      { userAgent: "*", allow: "/", disallow: ["/cart", "/products/"] },
      // Bug (ai-search-blocked): OAI-SearchBot and PerplexityBot are search bots, not training bots.
      { userAgent: ["GPTBot", "OAI-SearchBot", "PerplexityBot"], disallow: "/" },
    ],
    sitemap: "https://fernandclay.example/sitemap.xml",
  };
}
