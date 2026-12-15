import { bySourceFile, literal, metadataFixes, suggestedImage } from "../fixes.js";
import { affected, indexablePages } from "../page.js";
import { groupBy, plural } from "../text.js";
import type { PageData, Rule, SiteData } from "../types.js";
import { isLoopback, isServedOrigin, normalizePath, pageUrl, parseUrl, sitePath } from "../url.js";

const IMAGE_NOTE =
  "Put a 1200×630 image at public/og.png, or add an opengraph-image file next to the page.\nA page that sets openGraph replaces the openGraph of its layout, images included.";

type Kind = "missing" | "localhost" | "404";

export const brokenOgImage: Rule = {
  id: "broken-og-image",
  severity: "warning",
  title: "Share image is missing or broken",
  catches: "A page without og:image, or one whose og:image points to localhost or to a file that does not exist.",
  why: "Apps such as Slack, WhatsApp and LinkedIn show this image when someone shares your link; without it the preview is plain text.",
  sources: [{ label: "The Open Graph protocol: Basic metadata", url: "https://ogp.me/#metadata" }],
  scope: "page",
  check(site) {
    const found = indexablePages(site).flatMap((page) => {
      const kind = kindOf(page, site);
      return kind ? [{ page, kind }] : [];
    });
    return [...groupBy(found, ({ kind }) => kind).values()].map((group) => {
      const pages = group.map(({ page }) => page);
      const kind = group[0]?.kind ?? "missing";
      const one = pages.length === 1;
      const subject = one ? "One page" : plural(pages.length, "page");
      return {
        message: {
          missing: `${subject} ${one ? "has" : "have"} no share image (og:image).`,
          localhost: `${subject} ${one ? "has" : "have"} a share image that points to localhost.`,
          "404": `${subject} ${one ? "has" : "have"} a share image that does not exist (404).`,
        }[kind],
        pages: pages.map((page) => affected(page, page.ogImages[0] ? `og:image: ${page.ogImages[0]}` : undefined)),
        fixes:
          kind === "localhost"
            ? [
                {
                  ...(site.layout && { file: site.layout.file }),
                  language: "tsx" as const,
                  code: `metadataBase: new URL(${JSON.stringify(site.productionOrigin ?? "https://your-domain.com")}),`,
                  note: "Add this to the `metadata` export of the root layout. Next.js falls back to localhost when metadataBase is not set.\nOn Vercel it uses the deployment address instead, so there this may only happen in local builds.",
                },
              ]
            : kind === "missing" && bySourceFile(pages).length > 1
              ? [
                  {
                    ...(site.layout && { file: site.layout.file }),
                    language: "tsx" as const,
                    code: `openGraph: { images: [${literal(suggestedImage(site))}] },`,
                    note: `Add this to the \`metadata\` export of the root layout, so every page without its own openGraph uses it.\n${IMAGE_NOTE}`,
                  },
                ]
              : metadataFixes(pages, () => ({ ogImage: literal(suggestedImage(site)) }), IMAGE_NOTE),
      };
    });
  },
};

function kindOf(page: PageData, site: SiteData): Kind | null {
  const images = page.ogImages.filter(Boolean);
  const [image] = images;
  if (!image) return "missing";
  const url = parseUrl(image, pageUrl(page, site));
  if (!url) return null;
  if (isLoopback(url.hostname) && !isServedOrigin(url, site)) return "localhost";
  const path = sitePath(url, site);
  const probe = site.probes[path === null ? url.href : normalizePath(path)];
  return probe && (probe.status === 404 || probe.status === 410) ? "404" : null;
}
