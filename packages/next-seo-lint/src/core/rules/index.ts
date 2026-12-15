import type { Rule } from "../types.js";
import { aiSearchBlocked } from "./ai-search-blocked.js";
import { badCanonical } from "./bad-canonical.js";
import { brokenOgImage } from "./broken-og-image.js";
import { brokenSitemapUrl } from "./broken-sitemap-url.js";
import { canonicalAllHome } from "./canonical-all-home.js";
import { duplicateTitle } from "./duplicate-title.js";
import { invalidJsonld } from "./invalid-jsonld.js";
import { jsonldRequiredFields } from "./jsonld-required-fields.js";
import { missingDescription } from "./missing-description.js";
import { missingTitle } from "./missing-title.js";
import { noindexConflict } from "./noindex-conflict.js";
import { robotsBlocksPages } from "./robots-blocks-pages.js";

export const rules: Rule[] = [
  noindexConflict,
  robotsBlocksPages,
  badCanonical,
  canonicalAllHome,
  missingTitle,
  invalidJsonld,
  jsonldRequiredFields,
  brokenSitemapUrl,
  duplicateTitle,
  missingDescription,
  brokenOgImage,
  aiSearchBlocked,
];
