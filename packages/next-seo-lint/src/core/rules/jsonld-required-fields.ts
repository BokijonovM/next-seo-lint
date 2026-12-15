import { type CheckedType, checkedType, has, isNode, missingFields, type Node, pageEntities } from "../jsonld.js";
import { affected } from "../page.js";
import { groupBy, list, plural, unique } from "../text.js";
import type { Fix, PageData, Rule } from "../types.js";

const GUIDES: Record<CheckedType, { label: string; url: string }> = {
  Product: {
    label: "Google Search Central: Product snippet structured data",
    url: "https://developers.google.com/search/docs/appearance/structured-data/product-snippet",
  },
  BreadcrumbList: {
    label: "Google Search Central: Breadcrumb structured data",
    url: "https://developers.google.com/search/docs/appearance/structured-data/breadcrumb",
  },
  Event: {
    label: "Google Search Central: Event structured data",
    url: "https://developers.google.com/search/docs/appearance/structured-data/event",
  },
  JobPosting: {
    label: "Google Search Central: Job posting structured data",
    url: "https://developers.google.com/search/docs/appearance/structured-data/job-posting",
  },
  LocalBusiness: {
    label: "Google Search Central: Local business structured data",
    url: "https://developers.google.com/search/docs/appearance/structured-data/local-business",
  },
};

const ADDRESS = `address: {
  "@type": "PostalAddress",
  streetAddress: "TODO",
  addressLocality: "TODO",
  postalCode: "TODO",
  addressCountry: "TODO", // for example "US"
},`;

/** What to add for each missing field. Unknown values are marked TODO, never made up. */
const SNIPPETS: Record<string, string> = {
  name: `name: "TODO",`,
  "offers, review or aggregateRating": `offers: {
  "@type": "Offer",
  price: "TODO", // for example "28.00"
  priceCurrency: "TODO", // for example "USD"
},`,
  "offers.price": `offers: {
  // keep your other fields
  price: "TODO", // for example "28.00"
},`,
  "offers.lowPrice": `offers: {
  // keep your other fields
  lowPrice: "TODO", // the lowest price
},`,
  "offers.priceCurrency": `offers: {
  // keep your other fields
  priceCurrency: "TODO", // for example "USD"
},`,
  "aggregateRating.ratingValue": `aggregateRating: {
  // keep your other fields
  ratingValue: "TODO", // the real average
},`,
  "aggregateRating.ratingCount or reviewCount": `aggregateRating: {
  // keep your other fields
  ratingCount: "TODO", // the real number of ratings
},`,
  "review.author": `review: {
  // keep your other fields
  author: { "@type": "Person", name: "TODO" },
},`,
  "review.reviewRating": `review: {
  // keep your other fields
  reviewRating: { "@type": "Rating", ratingValue: "TODO" },
},`,
  "review.reviewRating.ratingValue": `review: {
  // keep your other fields
  reviewRating: { "@type": "Rating", ratingValue: "TODO" },
},`,
  itemListElement: `itemListElement: [
  { "@type": "ListItem", position: 1, name: "TODO", item: "https://TODO" },
  { "@type": "ListItem", position: 2, name: "TODO" },
],`,
  startDate: `startDate: "TODO", // for example "2027-05-21T19:00"`,
  location: `location: {
  "@type": "Place",
  name: "TODO",
  ${ADDRESS.replace(/\n/g, "\n  ")}
},`,
  "location.address": `location: {
  // keep your other fields
  ${ADDRESS.replace(/\n/g, "\n  ")}
},`,
  title: `title: "TODO", // the job title only`,
  description: `description: "TODO", // the full job description, as HTML`,
  datePosted: `datePosted: "TODO", // for example "2027-01-24"`,
  hiringOrganization: `hiringOrganization: { "@type": "Organization", name: "TODO" },`,
  jobLocation: `jobLocation: {
  "@type": "Place",
  ${ADDRESS.replace(/\n/g, "\n  ")}
},
// For a fully remote job, use these two instead:
// jobLocationType: "TELECOMMUTE",
// applicantLocationRequirements: { "@type": "Country", name: "TODO" },`,
  "jobLocation.address.addressCountry": `jobLocation: {
  "@type": "Place",
  ${ADDRESS.replace(/\n/g, "\n  ")}
},`,
  address: ADDRESS,
};

export const jsonldRequiredFields: Rule = {
  id: "jsonld-required-fields",
  severity: "error",
  title: "Structured data misses fields Google requires",
  catches: "Product, BreadcrumbList, Event, JobPosting or LocalBusiness data without a field that Google lists as required.",
  why: "Google only shows rich results, such as prices, ratings or event dates, for items that have every required field.",
  sources: [
    {
      label: "Google Search Central: General structured data guidelines",
      url: "https://developers.google.com/search/docs/appearance/structured-data/sd-policies",
    },
    ...Object.values(GUIDES),
  ],
  scope: "page",
  check(site) {
    const found = site.pages.flatMap((page) =>
      pageEntities(page).flatMap((node) => {
        const type = checkedType(node);
        const missing = type ? missingFields(node, type) : [];
        return type && missing.length > 0 ? [{ page, node, type, missing }] : [];
      }),
    );
    return [...groupBy(found, ({ type, missing }) => `${type} ${missing.join()}`).values()].flatMap((group) => {
      const item = group[0];
      if (!item) return [];
      const { type, missing } = item;
      const pages = new Map(group.map(({ page, node }) => [page.path, affected(page, label(node, type))]));
      const bySource = groupBy(group, ({ page }) => page.source?.file ?? page.route ?? page.path);
      return [
        {
          message: `${type} data on ${plural(pages.size, "page")} is missing ${list(missing)}.`,
          pages: [...pages.values()],
          fixes: [...bySource.values()].flatMap(([own]) => (own ? [fixFor(own.page, own.node, type, missing)] : [])),
        },
      ];
    });
  },
};

function label(node: Node, type: CheckedType): string {
  const name = node["name"] ?? node["title"];
  return typeof name === "string" && name ? `${type}: ${name}` : type;
}

function fixFor(page: PageData, node: Node, type: CheckedType, missing: string[]): Fix {
  const breadcrumb = missing.filter((field) => field.startsWith("itemListElement."));
  const snippets = missing
    .filter((field) => !breadcrumb.includes(field))
    .map((field) => (field === "name" && page.heading ? `name: ${JSON.stringify(page.heading)},` : (SNIPPETS[field] ?? "")));
  if (breadcrumb.length > 0) snippets.push(breadcrumbSnippet(node));
  return {
    ...(page.source && { file: page.source.file }),
    language: "ts",
    code: [`// In the object for ${label(node, type)}`, ...unique(snippets)].join("\n"),
    note: `Use values that visitors can see on the page. Google's field list: ${GUIDES[type].url}`,
  };
}

/** The page's own breadcrumb, with the gaps marked. */
function breadcrumbSnippet(node: Node): string {
  const value = node["itemListElement"];
  const items = (Array.isArray(value) ? value : [value]).filter(isNode);
  const lines = items.map((item, index) => {
    const target = item["item"];
    const name = item["name"] ?? (isNode(target) ? target["name"] : undefined);
    const url = isNode(target) ? target["@id"] : target;
    const last = index === items.length - 1;
    return `  { "@type": "ListItem", position: ${index + 1}, name: ${JSON.stringify(name ?? "TODO")}${
      has(item, "item") ? `, item: ${JSON.stringify(url)}` : last ? "" : `, item: "https://TODO"`
    } },`;
  });
  return `itemListElement: [\n${lines.join("\n")}\n],`;
}
