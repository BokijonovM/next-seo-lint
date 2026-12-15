import { blockedSearchBots, robotsFix } from "../robots-fix.js";
import { list } from "../text.js";
import type { Rule } from "../types.js";

export const aiSearchBlocked: Rule = {
  id: "ai-search-blocked",
  severity: "warning",
  title: "robots.txt blocks AI search engines",
  catches:
    "A robots.txt that blocks OAI-SearchBot, Claude-SearchBot or PerplexityBot. It never reports blocked training bots such as GPTBot, ClaudeBot or Google-Extended.",
  why: "These bots find pages to show and link in AI search answers; they are separate from the bots that collect training data.",
  sources: [
    { label: "OpenAI: Overview of OpenAI crawlers", url: "https://developers.openai.com/api/docs/bots" },
    {
      label: "Anthropic: How site owners can block the crawler",
      url: "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler",
    },
    { label: "Perplexity: Perplexity crawlers", url: "https://docs.perplexity.ai/docs/resources/perplexity-crawlers" },
  ],
  scope: "site",
  check(site) {
    const blocked = blockedSearchBots(site);
    if (blocked.length === 0) return [];
    const agents = list(blocked.map(({ bot }) => bot.agent));
    const products = list(blocked.map(({ bot }) => bot.product));
    return [
      {
        message: `robots.txt blocks ${agents}, so your pages can be left out of ${products}.`,
        pages: [{ path: "/robots.txt", ...(site.robotsFile !== undefined && { file: site.robotsFile }) }],
        fixes: [
          robotsFix(site, blocked, "If you block these bots on purpose, turn this check off with --ignore ai-search-blocked."),
        ],
      },
    ];
  },
};
