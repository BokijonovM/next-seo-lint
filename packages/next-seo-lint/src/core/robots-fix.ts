import { blockingRule, parseRobots, type RobotsRule } from "./robots.js";
import { toSource } from "./text.js";
import type { Fix, SiteData } from "./types.js";
import { normalizePath } from "./url.js";

/** Search crawlers only. Training bots such as GPTBot and ClaudeBot are the owner's choice. */
export const SEARCH_BOTS = [
  { agent: "OAI-SearchBot", product: "ChatGPT search" },
  { agent: "Claude-SearchBot", product: "Claude" },
  { agent: "PerplexityBot", product: "Perplexity" },
];

export interface BlockedPath {
  path: string;
  /** The User-agent line the rule belongs to: the bot's own name or "*". */
  agent: string;
  rule: RobotsRule;
}

/** The homepage and the working pages of the sitemap that robots.txt hides from Googlebot. */
export function blockedForGoogle(site: SiteData): BlockedPath[] {
  const robots = parseRobots(site.robotsTxt ?? "");
  const working = (site.sitemap ?? []).flatMap(({ path }) => {
    const probe = path === null ? undefined : site.probes[normalizePath(path)];
    const broken = probe && (probe.status === 404 || probe.status === 410 || probe.redirect !== undefined);
    return path === null || broken ? [] : [path];
  });
  return [...new Set([site.homePath, ...working].map(normalizePath))].flatMap((path) => {
    const match = blockingRule(robots, "Googlebot", path);
    return match ? [{ path, ...match }] : [];
  });
}

/** The AI search bots that may not read the homepage. */
export function blockedSearchBots(site: SiteData): (BlockedPath & { bot: (typeof SEARCH_BOTS)[number] })[] {
  const robots = parseRobots(site.robotsTxt ?? "");
  return SEARCH_BOTS.flatMap((bot) => {
    const match = blockingRule(robots, bot.agent, site.homePath);
    return match ? [{ bot, path: site.homePath, ...match }] : [];
  });
}

/** The site's own robots rules without the ones in `problems`. */
export function robotsFix(site: SiteData, problems: BlockedPath[], note: string): Fix {
  const robots = parseRobots(site.robotsTxt ?? "");
  const keep = (agent: string, rule: RobotsRule) =>
    rule.allow || !problems.some((item) => item.agent.toLowerCase() === agent.toLowerCase() && item.rule.path === rule.path);

  // Agents of one group can end up with different rules, so each keeps its own list here.
  const byRules = new Map<string, { agents: string[]; rules: RobotsRule[] }>();
  for (const group of robots.groups) {
    for (const agent of group.agents) {
      const rules = group.rules.filter((rule) => keep(agent, rule));
      // A group whose only rule was the problem is not needed any more.
      if (rules.length === 0 && group.rules.length > 0 && agent !== "*") continue;
      const key = JSON.stringify(rules);
      const known = byRules.get(key);
      if (known) known.agents.push(agent);
      else byRules.set(key, { agents: [agent], rules });
    }
  }
  const groups = [...byRules.values()];

  if (site.robotsFile?.endsWith(".txt")) {
    const blocks = groups.map(({ agents, rules }) =>
      [
        ...agents.map((agent) => `User-agent: ${agent}`),
        ...(rules.length > 0 ? rules.map((rule) => `${rule.allow ? "Allow" : "Disallow"}: ${rule.path}`) : ["Allow: /"]),
      ].join("\n"),
    );
    return {
      file: site.robotsFile,
      language: "txt",
      code: [...blocks, ...robots.sitemaps.map((url) => `Sitemap: ${url}`)].join("\n\n"),
      note,
    };
  }

  const single = <T>(items: T[]): T | T[] => (items.length === 1 && items[0] !== undefined ? items[0] : items);
  const rules = groups.map(({ agents, rules: list }) => {
    const allow = list.filter((rule) => rule.allow).map((rule) => rule.path);
    const disallow = list.filter((rule) => !rule.allow && rule.path).map((rule) => rule.path);
    return {
      userAgent: single(agents),
      ...(allow.length > 0 ? { allow: single(allow) } : disallow.length === 0 ? { allow: "/" } : {}),
      ...(disallow.length > 0 && { disallow: single(disallow) }),
    };
  });
  const value = { rules, ...(robots.sitemaps.length > 0 && { sitemap: single(robots.sitemaps) }) };
  const javascript = /\.[mc]?jsx?$/.test(site.robotsFile ?? "");
  return {
    file: site.robotsFile ?? "app/robots.ts",
    language: javascript ? "js" : "ts",
    code: [
      ...(javascript ? [] : [`import type { MetadataRoute } from "next";`, ``]),
      `export default function robots()${javascript ? "" : ": MetadataRoute.Robots"} {`,
      `  return ${toSource(value, 1)};`,
      `}`,
    ].join("\n"),
    note,
  };
}
