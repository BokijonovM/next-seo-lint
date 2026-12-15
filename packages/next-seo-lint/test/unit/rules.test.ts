import { describe, expect, it } from "vitest";
import { jsonLd, ORIGIN, page, run, SERVED, site } from "./helpers.js";
import { analyze } from "../../src/core/analyze.js";

const paths = (finding: { pages: { path: string }[] } | undefined) => finding?.pages.map(({ path }) => path);

it("finds nothing on a healthy site", () => {
  const healthy = site({
    pages: [page("/"), page("/about"), page("/blog/post")],
    sitemapPaths: ["/", "/about", "/blog/post"],
    robotsTxt: "User-agent: *\nAllow: /\nDisallow: /api/",
    probes: { "/": { status: 200 }, "/about": { status: 200 }, "/og.png": { status: 200 } },
  });
  expect(analyze(healthy)).toEqual([]);
});

describe("noindex-conflict", () => {
  const noindex = '<title>T</title><meta name="robots" content="noindex, nofollow">';

  it("reports a sitemap page with a noindex tag", () => {
    const [finding] = run("noindex-conflict", { pages: [page("/"), page("/sale", { head: noindex })], sitemapPaths: ["/sale"] });
    expect(paths(finding)).toEqual(["/sale"]);
    expect(finding?.severity).toBe("error");
    expect(finding?.fixes[0]?.code).toContain("index: true");
  });

  it("reports an X-Robots-Tag header", () => {
    const pages = [page("/"), page("/sale", { xRobotsTag: ["noindex"] })];
    const [finding] = run("noindex-conflict", { pages, sitemapPaths: ["/sale"] });
    expect(finding?.pages[0]?.detail).toContain("X-Robots-Tag");
    expect(finding?.fixes[0]?.note).toContain("next.config");
  });

  it("reports a homepage with noindex, even without a sitemap", () => {
    const [finding] = run("noindex-conflict", { pages: [page("/", { head: noindex })] });
    expect(finding?.message).toContain("homepage");
  });

  it.each([
    ["a noindex page that is not in the sitemap", { head: noindex }, ["/"]],
    ["a header for another bot", { xRobotsTag: ["otherbot: noindex, nofollow"] }, ["/cart"]],
    ["a header with other directives", { xRobotsTag: ["max-snippet: 20, unavailable_after: 25 Jun 2030 15:00:00 PST"] }, ["/cart"]],
    ["max-image-preview:none", { head: '<meta name="robots" content="index, max-image-preview:none">' }, ["/cart"]],
  ])("accepts %s", (_, options, sitemapPaths) => {
    expect(run("noindex-conflict", { pages: [page("/"), page("/cart", options)], sitemapPaths })).toEqual([]);
  });
});

describe("robots-blocks-pages", () => {
  it("reports sitemap pages under a disallowed folder, grouped by rule", () => {
    const findings = run("robots-blocks-pages", {
      robotsTxt: "User-agent: *\nDisallow: /products/\nDisallow: /cart",
      sitemapPaths: ["/", "/products", "/products/a", "/products/b"],
      robotsFile: "app/robots.ts",
    });
    expect(findings).toHaveLength(1);
    expect(paths(findings[0])).toEqual(["/products/a", "/products/b"]);
    expect(findings[0]?.fixes[0]?.code).toContain('disallow: "/cart"');
    expect(findings[0]?.fixes[0]?.code).not.toContain("/products/");
  });

  it("reports a blocked homepage", () => {
    const [finding] = run("robots-blocks-pages", { robotsTxt: "User-agent: *\nDisallow: /" });
    expect(finding?.message).toContain("your homepage");
  });

  it("returns a text fix for public/robots.txt", () => {
    const [finding] = run("robots-blocks-pages", {
      robotsTxt: "User-agent: *\nDisallow: /\n\nSitemap: https://shop.example/sitemap.xml",
      robotsFile: "public/robots.txt",
    });
    expect(finding?.fixes[0]).toMatchObject({
      language: "txt",
      code: "User-agent: *\nAllow: /\n\nSitemap: https://shop.example/sitemap.xml",
    });
  });

  it.each([
    ["a missing robots.txt", undefined],
    ["blocked pages that are not in the sitemap", "User-agent: *\nDisallow: /admin"],
    ["a longer Allow rule", "User-agent: *\nDisallow: /products/\nAllow: /products/a"],
    ["a separate group for Googlebot", "User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nAllow: /"],
  ])("accepts %s", (_, robotsTxt) => {
    expect(
      run("robots-blocks-pages", { ...(robotsTxt !== undefined && { robotsTxt }), sitemapPaths: ["/", "/products/a"] }),
    ).toEqual([]);
  });
});

describe("bad-canonical", () => {
  const canonical = (...hrefs: string[]) => ({
    head: `<title>T</title>${hrefs.map((href) => `<link rel="canonical" href="${href}">`).join("")}`,
  });
  const check = (hrefs: string[], data: Parameters<typeof site>[0] = {}) =>
    run("bad-canonical", { pages: [page("/"), page("/a", canonical(...hrefs))], ...data });

  it("reports localhost and shows the page's own path as the fix", () => {
    const [finding] = check(["http://localhost:3000/a"]);
    expect(finding?.message).toContain("localhost");
    expect(finding?.fixes[0]?.code).toContain('alternates: { canonical: "/a" }');
  });

  it.each([
    ["different canonicals", [`${ORIGIN}/a`, `${ORIGIN}/b`], "more than one", "error"],
    ["a repeated canonical", [`${ORIGIN}/a`, `${ORIGIN}/a`], "more than once", "warning"],
    ["a Vercel branch preview", ["https://shop-git-new-nav-team.vercel.app/a"], "preview", "error"],
    ["a Vercel deployment", ["https://shop-a1b2c3d4e-team.vercel.app/a"], "preview", "error"],
    ["a Netlify preview", ["https://deploy-preview-12--shop.netlify.app/a"], "preview", "error"],
  ])("reports %s", (_, hrefs, text, severity) => {
    const [finding] = check(hrefs);
    expect(finding?.message).toContain(text);
    expect(finding?.severity).toBe(severity);
  });

  it.each([
    ["missing", { status: 404 }, "404", "error"],
    ["permanently redirected", { status: 308, redirect: "/new" }, "redirects to another", "error"],
    ["temporarily redirected", { status: 307, redirect: "/new" }, "temporarily", "warning"],
    ["noindexed", { status: 200, noindex: true }, "noindex", "error"],
  ])("reports a %s target", (_, probe, text, severity) => {
    const [finding] = check([`${ORIGIN}/old`], { probes: { "/old": probe } });
    expect(finding?.message).toContain(text);
    expect(finding?.severity).toBe(severity);
  });

  it.each([
    ["a relative canonical", ["/a"]],
    ["a trailing slash", [`${ORIGIN}/a/`]],
    ["the www host", ["https://www.shop.example/a"]],
    ["a URL built from the request host", [`${SERVED}/a`]],
    ["another site", ["https://partner.example/a"]],
    ["a production address on vercel.app", ["https://my-shop.vercel.app/a"]],
    ["no canonical", []],
  ])("accepts %s", (_, hrefs) => {
    expect(check(hrefs, { probes: { "/a": { status: 200 } } })).toEqual([]);
  });

  it("accepts a noindex page that names itself", () => {
    const head = `<title>T</title><meta name="robots" content="noindex"><link rel="canonical" href="${ORIGIN}/a">`;
    expect(run("bad-canonical", { pages: [page("/a", { head })] })).toEqual([]);
  });
});

describe("canonical-all-home", () => {
  const toHome = { head: `<title>T</title><link rel="canonical" href="${ORIGIN}/">` };
  const home = page("/", { body: "<h1>Welcome</h1><p>Handmade bowls and mugs from a small studio</p>" });

  it("reports different pages that name the homepage", () => {
    const [finding] = run("canonical-all-home", {
      pages: [
        home,
        page("/about", { ...toHome, body: "<p>Two potters share one kiln since 2014</p>" }),
        page("/shipping", { ...toHome, body: "<p>Orders leave within three days</p>" }),
      ],
    });
    expect(paths(finding)).toEqual(["/about", "/shipping"]);
    expect(finding?.fixes[0]?.code).toContain('canonical: "/about"');
    expect(finding?.fixes[1]?.code).toContain('canonical: "/shipping"');
  });

  it("accepts copies of the homepage", () => {
    const copy = { ...toHome, body: "<h1>Welcome</h1><p>Handmade bowls and mugs from a small studio</p>" };
    expect(run("canonical-all-home", { pages: [home, page("/?ref=x", copy), page("/home", copy)] })).toEqual([]);
  });

  it("accepts a single page, which can be deliberate", () => {
    expect(run("canonical-all-home", { pages: [home, page("/start", { ...toHome, body: "<p>Start here now</p>" })] })).toEqual([]);
  });
});

describe("missing-title", () => {
  it("reports missing and empty titles and suggests the heading", () => {
    const [finding] = run("missing-title", {
      pages: [page("/a", { head: "", body: "<h1>Contact us</h1>" }), page("/b", { head: "<title> </title>" })],
    });
    expect(paths(finding)).toEqual(["/a", "/b"]);
    expect(finding?.fixes[0]?.code).toContain('title: "Contact us"');
  });

  it("does not count the title of an icon", () => {
    const pages = [page("/a", { head: "", body: "<svg><title>Logo</title></svg>" })];
    expect(run("missing-title", { pages })).toHaveLength(1);
  });

  it("accepts a title that was streamed into the body", () => {
    const pages = [page("/a", { head: "", body: "<div hidden><title>Search</title></div>" })];
    expect(run("missing-title", { pages })).toEqual([]);
  });

  it("accepts a noindex page without a title", () => {
    expect(run("missing-title", { pages: [page("/a", { head: '<meta name="robots" content="noindex">' })] })).toEqual([]);
  });
});

describe("invalid-jsonld", () => {
  const check = (data: unknown) => run("invalid-jsonld", { pages: [page("/", { body: jsonLd(data) })] });

  it("explains a trailing comma and repairs the page's own data", () => {
    const [finding] = check('{"@context":"https://schema.org","@type":"Product","name":"Mug, large",}');
    expect(finding?.message).toContain("comma before the closing }");
    expect(finding?.fixes[0]?.code).toContain('name: "Mug, large"');
    expect(finding?.fixes[0]?.code).toContain("dangerouslySetInnerHTML");
  });

  it.each([
    ["escaped quotes", "{&quot;@type&quot;:1}", "&quot;"],
    ["an unescaped quote", '{"name":"The "best" mug"}', "not escaped"],
    ["an empty script", "", "empty"],
    ["undefined", '{"name":undefined}', "undefined"],
    ["no @context", { "@type": "Product", name: "Mug" }, "@context"],
    ["no @type", { "@context": "https://schema.org", name: "Mug" }, "@type"],
    ["an untyped @graph item", { "@context": "https://schema.org", "@graph": [{ name: "Mug" }] }, "@type"],
  ])("reports %s", (_, data, text) => {
    const [finding] = check(data);
    expect(finding?.severity).toBe("error");
    expect(finding?.message).toContain(text);
  });

  it("only warns about a raw line break, which some parsers accept", () => {
    expect(check('{"@context":"https://schema.org","@type":"Product","name":"Mug\nlarge"}')[0]?.severity).toBe("warning");
  });

  it.each([
    ["an object", { "@context": "https://schema.org", "@type": "Thing" }],
    ["an array", [{ "@context": "https://schema.org", "@type": "Thing" }]],
    ["a @graph", { "@context": "https://schema.org", "@graph": [{ "@type": "Thing" }, { "@id": "#org", name: "x" }] }],
    ["full IRIs", { "@type": "http://schema.org/Thing", "http://schema.org/name": "Mug" }],
  ])("accepts %s", (_, data) => {
    expect(check(data)).toEqual([]);
  });

  it("ignores other scripts", () => {
    expect(run("invalid-jsonld", { pages: [page("/", { body: "<script>{,}</script>" })] })).toEqual([]);
  });
});

describe("jsonld-required-fields", () => {
  const check = (...data: object[]) =>
    run("jsonld-required-fields", {
      pages: [page("/", { body: data.map((item) => jsonLd({ "@context": "https://schema.org", ...item })).join("") })],
    });
  const address = { "@type": "PostalAddress", streetAddress: "1 Main St", addressCountry: "US" };
  const offers = { "@type": "Offer", price: 0 };
  const job = {
    "@type": "JobPosting",
    title: "Potter",
    description: "<p>Throw bowls</p>",
    datePosted: "2026-12-01",
    hiringOrganization: { "@type": "Organization", name: "Shop" },
  };
  const crumb = (position: number, item?: string) => ({ "@type": "ListItem", position, name: `P${position}`, ...(item && { item }) });

  it.each([
    ["Product without offers", { "@type": "Product", name: "Mug" }, "offers, review or aggregateRating"],
    ["Product without name", { "@type": "Product", offers }, "name"],
    ["Offer without price", { "@type": "Product", name: "Mug", offers: { "@type": "Offer" } }, "offers.price"],
    ["AggregateOffer without currency", { "@type": "Product", name: "Mug", offers: { "@type": "AggregateOffer", lowPrice: 1 } }, "offers.priceCurrency"],
    ["rating without count", { "@type": "Product", name: "Mug", aggregateRating: { ratingValue: 4 } }, "ratingCount or reviewCount"],
    ["review without author", { "@type": "Product", name: "Mug", review: { reviewRating: { ratingValue: 4 } } }, "review.author"],
    ["breadcrumb item without URL", { "@type": "BreadcrumbList", itemListElement: [crumb(1), crumb(2)] }, "itemListElement.item"],
    ["Event without date", { "@type": "MusicEvent", name: "Show", location: { "@type": "Place", address } }, "startDate"],
    ["Event without address", { "@type": "Event", name: "Show", startDate: "2027-01-01", location: { "@type": "Place" } }, "location.address"],
    ["JobPosting without location", job, "jobLocation"],
    ["JobPosting without country", { ...job, jobLocation: { address: { streetAddress: "1 Main St" } } }, "addressCountry"],
    ["Restaurant without address", { "@type": "Restaurant", name: "Cafe" }, "address"],
  ])("reports %s", (_, data, field) => {
    const [finding] = check(data);
    expect(finding?.message).toContain(field);
    expect(finding?.fixes[0]?.code).toContain("TODO");
  });

  it.each([
    ["Product with a free offer", { "@type": "Product", name: "Mug", offers }],
    ["Product with priceSpecification", { "@type": "Product", name: "Mug", offers: { "@type": "Offer", priceSpecification: { price: 1 } } }],
    ["Product with only a rating", { "@type": "Product", name: "Mug", aggregateRating: { ratingValue: 4, reviewCount: 2 } }],
    ["last breadcrumb item without URL", { "@type": "BreadcrumbList", itemListElement: [crumb(1, ORIGIN), crumb(2)] }],
    ["breadcrumb named by its item", { "@type": "BreadcrumbList", itemListElement: [{ position: 1, item: { "@id": ORIGIN, name: "Home" } }] }],
    ["Event", { "@type": "Event", name: "Show", startDate: "2027-01-01", location: { "@type": "Place", address } }],
    ["online Event", { "@type": "Event", name: "Show", startDate: "2027-01-01", location: { "@type": "VirtualLocation", url: ORIGIN } }],
    ["remote JobPosting", { ...job, jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: "US" } }],
    ["LocalBusiness", { "@type": ["Plumber", "Electrician"], name: "Fix", address }],
    ["a type without required fields", { "@type": "Organization" }],
    ["a product inside a list, which only needs a link", { "@type": "ItemList", itemListElement: [{ item: { "@type": "Product", url: ORIGIN } }] }],
    ["a reference", { "@type": "LocalBusiness", "@id": "#shop" }],
  ])("accepts %s", (_, data) => {
    expect(check(data)).toEqual([]);
  });

  it("joins one item that is described in two scripts", () => {
    expect(check({ "@type": "Product", "@id": "#mug", name: "Mug" }, { "@type": "Product", "@id": "#mug", offers })).toEqual([]);
  });

  it("keeps the page's own breadcrumb in the fix", () => {
    const [finding] = check({ "@type": "BreadcrumbList", itemListElement: [crumb(1), crumb(2)] });
    expect(finding?.fixes[0]?.code).toContain('name: "P1", item: "https://TODO"');
  });
});

describe("broken-sitemap-url", () => {
  it("separates missing, failing and redirected URLs", () => {
    const findings = run("broken-sitemap-url", {
      sitemapPaths: ["/", "/gone", "/fails", "/old"],
      sitemapFile: "app/sitemap.ts",
      probes: {
        "/": { status: 200 },
        "/gone": { status: 404 },
        "/fails": { status: 500 },
        "/old": { status: 308, redirect: "/new" },
      },
    });
    expect(findings.map((finding) => paths(finding))).toEqual([["/gone"], ["/fails"], ["/old"]]);
    expect(findings[2]?.fixes[0]?.code).toBe(`- ${ORIGIN}/old\n+ ${ORIGIN}/new`);
  });

  it("accepts working pages, unchecked pages, other hosts and pages behind a login", () => {
    expect(
      run("broken-sitemap-url", {
        sitemap: [
          { url: `${ORIGIN}/`, path: "/" },
          { url: `${ORIGIN}/unchecked`, path: "/unchecked" },
          { url: "https://other.example/x", path: null },
          { url: `${ORIGIN}/members`, path: "/members" },
        ],
        probes: { "/": { status: 200 }, "/members": { status: 401 } },
      }),
    ).toEqual([]);
  });
});

describe("duplicate-title", () => {
  const same = (path: string, extra = "") =>
    page(path, { head: `<title>Product</title>${extra}`, body: `<h1>Item ${path}</h1>` });

  it("lists every affected route in one finding", () => {
    const findings = run("duplicate-title", { pages: [page("/"), same("/a"), same("/b"), same("/c")] });
    expect(findings).toHaveLength(1);
    expect(paths(findings[0])).toEqual(["/a", "/b", "/c"]);
    expect(findings[0]?.severity).toBe("warning");
  });

  it("shows each page's own value for a dynamic route", () => {
    const source = { file: "app/products/[slug]/page.tsx", metadata: "dynamic" } as const;
    const route = "/products/[slug]";
    const pages = ["/products/a", "/products/b"].map((path) => ({ ...same(path), route, source: page("/", { source }).source }));
    const [finding] = run("duplicate-title", { pages: pages as ReturnType<typeof page>[] });
    expect(finding?.fixes).toHaveLength(1);
    expect(finding?.fixes[0]?.code).toContain('// /products/b → "Item /products/b"');
    expect(finding?.fixes[0]?.note).toContain("generateMetadata");
  });

  it("does not suggest one heading for several pages", () => {
    const list = (path: string) => page(path, { head: "<title>Blog</title>", body: "<h1>All posts</h1>" });
    const [finding] = run("duplicate-title", { pages: [list("/blog/2024"), list("/blog/2025"), same("/a"), same("/b")] });
    expect(finding?.fixes.map(({ code }) => code).join()).not.toContain("All posts");
    expect(finding?.fixes[0]?.code).toContain("TODO: a title that only /blog/2024 has");
  });

  it.each([
    ["distinct titles", [page("/a"), page("/b")]],
    ["a copy with a canonical to the original", [same("/a"), same("/a?sort=price", `<link rel="canonical" href="${ORIGIN}/a">`)]],
    ["a noindex page", [same("/a"), same("/b", '<meta name="robots" content="noindex">')]],
    ["translations linked with hreflang", [same("/en"), same("/de", `<link rel="alternate" hreflang="en" href="${ORIGIN}/en">`)]],
  ])("accepts %s", (_, pages) => {
    expect(run("duplicate-title", { pages })).toEqual([]);
  });
});

describe("missing-description", () => {
  it("reports it and suggests the first paragraph", () => {
    const body = "<h1>Contact</h1><p>Write to us, or visit the studio on Saturdays from ten to four.</p>";
    const [finding] = run("missing-description", { pages: [page("/", { head: "<title>T</title>", body })] });
    expect(finding?.severity).toBe("warning");
    expect(finding?.fixes[0]?.code).toContain('description: "Write to us, or visit the studio');
  });

  it("writes next/head for a Pages Router site whose files are unknown", () => {
    const body = '<h1>Contact</h1><script id="__NEXT_DATA__" type="application/json">{}</script>';
    const [finding] = run("missing-description", { pages: [page("/", { head: "<title>T</title>", body })] });
    expect(finding?.fixes[0]?.code).toContain("next/head");
    expect(finding?.fixes[0]?.code).not.toContain("export const metadata");
  });

  it("accepts pages with a description, and noindex pages", () => {
    const pages = [page("/"), page("/cart", { head: '<title>T</title><meta name="robots" content="noindex">' })];
    expect(run("missing-description", { pages })).toEqual([]);
  });
});

describe("broken-og-image", () => {
  const image = (url: string) => page("/a", { head: `<title>T</title><meta property="og:image" content="${url}">` });

  it.each([
    ["a missing image", page("/a", { head: "<title>T</title>" }), {}, "no share image"],
    ["localhost", image("http://localhost:3000/og.png"), {}, "localhost"],
    ["a 404", image(`${ORIGIN}/gone.png`), { "/gone.png": { status: 404 } }, "404"],
    ["a 404 on another host", image("https://cdn.example/x.png"), { "https://cdn.example/x.png": { status: 404 } }, "404"],
  ])("reports %s", (_, item, probes, text) => {
    const [finding] = run("broken-og-image", { pages: [item], probes });
    expect(finding?.message).toContain(text);
    expect(finding?.severity).toBe("warning");
  });

  it.each([
    ["a working image", image(`${ORIGIN}/og.png`), { "/og.png": { status: 200 } }],
    ["an image that was not requested", image("https://cdn.example/x.png"), {}],
    ["an image host that refuses robots", image("https://cdn.example/x.png"), { "https://cdn.example/x.png": { status: 403 } }],
    ["the address the server runs on", image(`${SERVED}/og.png`), { "/og.png": { status: 200 } }],
  ])("accepts %s", (_, item, probes) => {
    expect(run("broken-og-image", { pages: [item], probes })).toEqual([]);
  });
});

describe("ai-search-blocked", () => {
  it("names the blocked search bots and keeps training bots blocked in the fix", () => {
    const [finding] = run("ai-search-blocked", {
      robotsTxt: "User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nUser-agent: OAI-SearchBot\nUser-agent: PerplexityBot\nDisallow: /",
    });
    expect(finding?.message).toContain("OAI-SearchBot and PerplexityBot");
    expect(finding?.message).not.toContain("GPTBot");
    expect(finding?.fixes[0]?.code).toContain('userAgent: "GPTBot"');
    expect(finding?.fixes[0]?.code).not.toContain("OAI-SearchBot");
  });

  it("reports a block for everyone", () => {
    expect(run("ai-search-blocked", { robotsTxt: "User-agent: *\nDisallow: /" })[0]?.message).toContain("Claude-SearchBot");
  });

  it("never reports blocked training bots", () => {
    const robotsTxt = ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot"].map((bot) => `User-agent: ${bot}\nDisallow: /`).join("\n\n");
    expect(run("ai-search-blocked", { robotsTxt })).toEqual([]);
  });

  it("accepts a search bot that is only kept out of one folder", () => {
    expect(run("ai-search-blocked", { robotsTxt: "User-agent: OAI-SearchBot\nDisallow: /cart" })).toEqual([]);
  });
});
