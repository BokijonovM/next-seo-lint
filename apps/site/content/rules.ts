import type { RuleId } from "next-seo-lint/core";

export interface Example {
  file: string;
  code: string;
  /** Line numbers, starting at 1, that cause the problem. */
  marks?: number[];
}

export interface RuleContent {
  /** Two or three sentences for someone who has never heard of the topic. */
  explain: string;
  bad: Example;
  fixed: Example;
  afterFix?: string;
  /** How to find the problem without this tool. */
  check: { text: string; command?: string };
}

export const ruleContent: Record<RuleId, RuleContent> = {
  "noindex-conflict": {
    explain:
      "noindex is a tag or header that tells search engines to leave a page out of their results. It is right for a cart or an account page. It usually becomes a problem when it was added before a launch and nobody removed it.",
    bad: {
      file: "app/sale/page.tsx",
      code: `export const metadata: Metadata = {
  title: "Seconds sale",
  robots: { index: false },
};`,
      marks: [3],
    },
    fixed: {
      file: "app/sale/page.tsx",
      code: `export const metadata: Metadata = {
  title: "Seconds sale",
};`,
    },
    afterFix:
      "Pages are indexable by default, so you can delete the setting. If the page really should stay hidden, keep noindex and take the page out of your sitemap.",
    check: {
      text: "Look for noindex in the HTML and in the response headers. A header can come from next.config, a proxy file or your host.",
      command: `curl -sD - https://your-domain.com/sale | grep -i noindex`,
    },
  },
  "robots-blocks-pages": {
    explain:
      "robots.txt lists the parts of a site that crawlers may not request. A rule matches every address that starts with it, so a short rule often blocks more than you meant. When two rules match, Google follows the longer one.",
    bad: {
      file: "app/robots.ts",
      code: `export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: ["/cart", "/products/"],
    },
  };
}`,
      marks: [5],
    },
    fixed: {
      file: "app/robots.ts",
      code: `export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: "/cart",
    },
  };
}`,
    },
    afterFix:
      "Do not use robots.txt to hide a page from Google. A blocked page can still show up as a bare address, because Google never gets to read its noindex.",
    check: {
      text: "Open /robots.txt on your site and compare each Disallow line with the pages in your sitemap.",
      command: `curl -s https://your-domain.com/robots.txt`,
    },
  },
  "bad-canonical": {
    explain:
      "When the same content is available at several addresses, the canonical tag names the one that search engines should show. It has to be an address that works. A common mistake is a development or preview address that came from an environment variable.",
    bad: {
      file: "app/guide/page.tsx",
      code: `export const metadata: Metadata = {
  alternates: {
    canonical: "http://localhost:3000/guide",
  },
};`,
      marks: [3],
    },
    fixed: {
      file: "app/guide/page.tsx",
      code: `export const metadata: Metadata = {
  alternates: {
    canonical: "/guide",
  },
};`,
    },
    afterFix:
      "Set metadataBase: new URL(\"https://your-domain.com\") once in the root layout, and Next.js turns every path into a full address.",
    check: {
      text: "Find the canonical in the HTML, then open that address. It should load without a redirect.",
      command: `curl -s https://your-domain.com/guide | grep -o '<link rel="canonical"[^>]*>'`,
    },
  },
  "canonical-all-home": {
    explain:
      "Metadata in a layout applies to every page below it. A canonical in the root layout therefore tells search engines that each page is a copy of the homepage, unless the page sets its own.",
    bad: {
      file: "app/layout.tsx",
      code: `export const metadata: Metadata = {
  metadataBase: new URL("https://your-domain.com"),
  alternates: { canonical: "/" },
};`,
      marks: [3],
    },
    fixed: {
      file: "app/layout.tsx",
      code: `export const metadata: Metadata = {
  metadataBase: new URL("https://your-domain.com"),
};`,
    },
    afterFix:
      "Set the canonical in each page instead, for example alternates: { canonical: \"/about\" } in app/about/page.tsx. A page without a canonical is fine too.",
    check: {
      text: "Open two different pages and compare their canonical tags. They should not be the same.",
      command: `curl -s https://your-domain.com/about | grep -o '<link rel="canonical"[^>]*>'`,
    },
  },
  "missing-title": {
    explain:
      "The title is the text in the browser tab, and usually the headline of a search result. In the App Router a page gets one only if it, or a layout above it, exports metadata. A client component cannot export metadata at all.",
    bad: {
      file: "app/contact/page.tsx",
      code: `export default function ContactPage() {
  return <h1>Contact the studio</h1>;
}`,
      marks: [1],
    },
    fixed: {
      file: "app/contact/page.tsx",
      code: `import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact the studio",
};

export default function ContactPage() {
  return <h1>Contact the studio</h1>;
}`,
    },
    afterFix: 'If the file starts with "use client", put the metadata in a layout.tsx next to it.',
    check: { text: "Open the page and look at the browser tab. If it shows the address, the title is missing." },
  },
  "invalid-jsonld": {
    explain:
      "JSON-LD is a block of JSON that describes a page to search engines: a product, an event, a breadcrumb. One extra comma or an unescaped quote makes the whole block unreadable, and the page itself looks perfectly normal.",
    bad: {
      file: "app/faq/page.tsx",
      code: `const jsonLd = \`{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Speckled Mug",
}\`;

<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: jsonLd }}
/>`,
      marks: [4],
    },
    fixed: {
      file: "app/faq/page.tsx",
      code: `const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Speckled Mug",
};

<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{
    __html: JSON.stringify(jsonLd).replace(/</g, "\\\\u003c"),
  }}
/>`,
    },
    afterFix:
      "JSON.stringify always writes valid JSON. The replace call keeps text such as </script> in your data from ending the script early.",
    check: {
      text: "Paste the page's address or code into Google's Rich Results Test, which shows the line that cannot be read.",
    },
  },
  "jsonld-required-fields": {
    explain:
      "Google can show extra details for some kinds of pages, such as a price or an event date. Each kind has fields that must be there. This rule checks Product, BreadcrumbList, Event, JobPosting and LocalBusiness against Google's lists.",
    bad: {
      file: "app/products/[slug]/page.tsx",
      code: `const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: product.name,
};`,
      marks: [3],
    },
    fixed: {
      file: "app/products/[slug]/page.tsx",
      code: `const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: product.name,
  offers: {
    "@type": "Offer",
    price: product.price,
    priceCurrency: "USD",
  },
};`,
    },
    afterFix:
      "A Product needs offers, review or aggregateRating. Only add values that visitors can see on the page: Google does not accept invented ratings. Complete data makes a page eligible for these results; it does not guarantee them.",
    check: { text: "Run the page through Google's Rich Results Test and look for critical issues." },
  },
  "broken-sitemap-url": {
    explain:
      "The sitemap is a list of the pages you want in search results. It goes stale when a product is deleted or a page moves, because nothing in Next.js connects the list to your routes.",
    bad: {
      file: "app/sitemap.ts",
      code: `export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://your-domain.com" },
    { url: "https://your-domain.com/shop" }, // redirects to /products
    { url: "https://your-domain.com/products/old-teapot" }, // 404
  ];
}`,
      marks: [4, 5],
    },
    fixed: {
      file: "app/sitemap.ts",
      code: `export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://your-domain.com" },
    { url: "https://your-domain.com/products" },
  ];
}`,
    },
    afterFix: "Build the list from the same data that builds your pages, so a deleted product leaves both at once.",
    check: {
      text: "Request an address from your sitemap. The first line of the answer should say 200.",
      command: `curl -sI https://your-domain.com/shop | head -1`,
    },
  },
  "duplicate-title": {
    explain:
      "Pages that share a title look the same in search results, in browser tabs and in bookmarks. It often happens on dynamic routes, where a fixed metadata export gives every item one title.",
    bad: {
      file: "app/products/[slug]/page.tsx",
      code: `export const metadata: Metadata = {
  title: "Product",
};`,
      marks: [2],
    },
    fixed: {
      file: "app/products/[slug]/page.tsx",
      code: `export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  return { title: product.name };
}`,
    },
    afterFix:
      "Translations that are linked with hreflang may share a title, and so may copies that name one canonical page. This rule does not report those.",
    check: { text: "Open a few pages of the same kind side by side and compare the text in their tabs." },
  },
  "missing-description": {
    explain:
      "The description is a short summary in the HTML that visitors do not see on the page. Google may show it under the title in results when it fits the search better than text from the page.",
    bad: {
      file: "app/contact/page.tsx",
      code: `export const metadata: Metadata = {
  title: "Contact the studio",
};`,
      marks: [1],
    },
    fixed: {
      file: "app/contact/page.tsx",
      code: `export const metadata: Metadata = {
  title: "Contact the studio",
  description: "Email the studio or visit us on Saturdays from ten to four.",
};`,
    },
    afterFix: "Write one or two sentences about this page in particular. There is no length that Google requires.",
    check: {
      text: "Search the HTML for the description tag.",
      command: `curl -s https://your-domain.com/contact | grep -o '<meta name="description"[^>]*>'`,
    },
  },
  "broken-og-image": {
    explain:
      "og:image is the picture that chat apps and social networks show next to a shared link. Next.js needs to know your domain to write its full address. If metadataBase is missing, the address can point to localhost, where nobody else can load it.",
    bad: {
      file: "app/layout.tsx",
      code: `export const metadata: Metadata = {
  openGraph: { images: ["/og.png"] }, // becomes http://localhost:3000/og.png
};`,
      marks: [2],
    },
    fixed: {
      file: "app/layout.tsx",
      code: `export const metadata: Metadata = {
  metadataBase: new URL("https://your-domain.com"),
  openGraph: { images: ["/og.png"] },
};`,
    },
    afterFix:
      "A page that sets its own openGraph replaces the whole object from the layout, so repeat the image there. On Vercel, Next.js fills in the deployment's address when metadataBase is missing.",
    check: {
      text: "Find the image address in the HTML and open it in a private window.",
      command: `curl -s https://your-domain.com | grep -o '<meta property="og:image"[^>]*>'`,
    },
  },
  "ai-search-blocked": {
    explain:
      "AI companies use separate bots for separate jobs. Some collect text to train models, and others find pages to show and link in answers. Lists that block \"AI bots\" often contain both, so a site that only wanted to stay out of training disappears from AI search too.",
    bad: {
      file: "app/robots.ts",
      code: `export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      { userAgent: ["GPTBot", "OAI-SearchBot"], disallow: "/" },
    ],
  };
}`,
      marks: [5],
    },
    fixed: {
      file: "app/robots.ts",
      code: `export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      { userAgent: "GPTBot", disallow: "/" },
    ],
  };
}`,
    },
    afterFix:
      "Blocking training bots such as GPTBot, ClaudeBot or Google-Extended is your choice, and this rule never reports it. If you want to stay out of AI search as well, turn the rule off.",
    check: {
      text: "Look in robots.txt for OAI-SearchBot, Claude-SearchBot and PerplexityBot.",
      command: `curl -s https://your-domain.com/robots.txt | grep -iE -A3 'OAI-SearchBot|Claude-SearchBot|PerplexityBot'`,
    },
  },
};
