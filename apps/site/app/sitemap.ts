import type { MetadataRoute } from "next";
import { rules, SITE_URL } from "next-seo-lint/core";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/playground", "/docs", "/rules", ...rules.map(({ id }) => `/rules/${id}`)];
  return paths.map((path) => ({ url: SITE_URL + path }));
}
