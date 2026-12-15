import { ruleUrl } from "./constants.js";
import { metadataFix, sourceKey, writesWholeExport } from "./fixes.js";
import { blockedForGoogle, blockedSearchBots, robotsFix } from "./robots-fix.js";
import { rules } from "./rules/index.js";
import { unique } from "./text.js";
import type {
  Finding,
  Fix,
  LintConfig,
  MetadataFields,
  MetadataRequest,
  PageData,
  Rule,
  RuleId,
  RuleResult,
  SiteData,
} from "./types.js";
import { matchesGlob } from "./url.js";

/** Runs the rules on a site. Errors come first; otherwise findings keep the order of the rules. */
export function analyze(site: SiteData, config: LintConfig = {}): Finding[] {
  const ignored = (path: string) => (config.ignorePaths ?? []).some((glob) => matchesGlob(path, glob));
  const visible: SiteData = {
    ...site,
    pages: site.pages.filter((page) => !ignored(page.path)),
    ...(site.sitemap && { sitemap: site.sitemap.filter(({ path }) => path === null || !ignored(path)) }),
  };

  const results = rules.flatMap((rule) => {
    const level = config.rules?.[rule.id];
    if (level === "off" || (site.scope === "page" && rule.scope === "site")) return [];
    return rule.check(visible).map((result) => ({ rule, result, severity: level ?? result.severity ?? rule.severity }));
  });

  const fixesOf = combineFixes(results, visible);
  const findings = results.map(
    ({ rule, result, severity }): Finding => ({
      rule: rule.id,
      severity,
      message: result.message,
      why: rule.why,
      pages: result.pages,
      fixes: fixesOf(rule, result),
      docs: ruleUrl(rule.id),
      source: rule.sources[0].url,
    }),
  );
  return [
    ...findings.filter(({ severity }) => severity === "error"),
    ...findings.filter(({ severity }) => severity === "warning"),
  ];
}

/**
 * Makes fixes safe to paste one after another: when several problems are in one file and the fix is
 * the whole file or the whole `metadata` export, every finding shows the version that fixes them all.
 */
function combineFixes(results: { rule: Rule; result: RuleResult }[], site: SiteData) {
  const requests = new Map<string, { rule: Rule; request: MetadataRequest }[]>();
  for (const { rule, result } of results) {
    for (const request of result.fixes) {
      if (!("pages" in request) || !writesWholeExport(request.pages[0])) continue;
      const key = sourceKey(request.pages[0]);
      requests.set(key, [...(requests.get(key) ?? []), { rule, request }]);
    }
  }
  const robotsRules = results.filter(({ rule }) => ROBOTS_RULES.includes(rule.id));
  const bothRobots = new Set(robotsRules.map(({ rule }) => rule.id)).size > 1;

  return (rule: Rule, result: RuleResult): Fix[] =>
    result.fixes.map((fix) => {
      if (!("pages" in fix)) {
        if (!bothRobots || !ROBOTS_RULES.includes(rule.id)) return fix;
        const others = ROBOTS_RULES.filter((id) => id !== rule.id);
        const note = [`This also fixes ${others.join(", ")}, so you only need to paste it once.`, fix.note].join("\n");
        return robotsFix(site, [...blockedForGoogle(site), ...blockedSearchBots(site)], note);
      }
      const group = requests.get(sourceKey(fix.pages[0])) ?? [];
      const others = unique(group.filter((item) => item.rule.id !== rule.id).map((item) => item.rule.id));
      if (!writesWholeExport(fix.pages[0]) || others.length === 0) return metadataFix(fix, site);
      const fields = (page: PageData): MetadataFields =>
        Object.assign({}, ...group.map(({ request }) => request.fields(page))) as MetadataFields;
      const note = [`This also fixes ${others.join(", ")} for this page, so you only need to paste it once.`, fix.note];
      return metadataFix({ pages: fix.pages, fields, note: note.filter(Boolean).join("\n") }, site);
    });
}

const ROBOTS_RULES: RuleId[] = ["robots-blocks-pages", "ai-search-blocked"];

/** Checks one page's HTML on its own. Rules that need the whole site are skipped. */
export function singlePageSite(page: SiteData["pages"][number], origin: string): SiteData {
  return {
    scope: "page",
    servedOrigin: origin,
    productionOrigin: origin,
    hosts: [new URL(origin).host],
    homePath: "/",
    pages: [page],
    probes: {},
  };
}
