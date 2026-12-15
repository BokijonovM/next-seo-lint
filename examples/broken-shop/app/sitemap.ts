import type { MetadataRoute } from "next";
import { products } from "@/lib/products";

const site = "https://fernandclay.example";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: site },
    { url: `${site}/products` },
    ...products.map((product) => ({ url: `${site}/products/${product.slug}` })),
    { url: `${site}/about` },
    { url: `${site}/shipping` },
    { url: `${site}/contact` },
    { url: `${site}/faq` },
    { url: `${site}/blog/glaze-guide` },
    { url: `${site}/sale` },
    // Bug (broken-sitemap-url): this product was removed, and /shop now redirects to /products.
    { url: `${site}/products/old-teapot` },
    { url: `${site}/shop` },
  ];
}
