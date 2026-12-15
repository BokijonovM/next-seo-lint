/** robots.txt, read the way Google documents it (RFC 9309 with * and $ wildcards). */

export interface RobotsRule {
  allow: boolean;
  path: string;
}

export interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
}

export interface RobotsFile {
  groups: RobotsGroup[];
  sitemaps: string[];
}

export function parseRobots(text: string): RobotsFile {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;

  for (const rawLine of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, "");
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === "user-agent") {
      // Agents that follow each other share one group; any other field in between is ignored.
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value);
    } else if (field === "allow" || field === "disallow") {
      // An empty "Disallow:" allows everything, but it still ends the list of agents.
      current?.rules.push({ allow: field === "allow", path: value });
    } else if (field === "sitemap" && value) {
      sitemaps.push(value);
    }
  }
  return { groups, sitemaps };
}

function agentToken(agent: string): string {
  if (agent.trim() === "*") return "*";
  return (/^[a-z0-9_-]+/i.exec(agent.trim())?.[0] ?? "").toLowerCase();
}

/** The rules a crawler follows, and the agent name they were listed under. */
export function rulesFor(robots: RobotsFile, agent: string): { agent: string; rules: RobotsRule[] } | null {
  for (const wanted of [agent.toLowerCase(), "*"]) {
    const groups = robots.groups.filter((group) => group.agents.some((name) => agentToken(name) === wanted));
    if (groups.length > 0) {
      return { agent: wanted === "*" ? "*" : agent, rules: groups.flatMap((group) => group.rules) };
    }
  }
  return null;
}

function encodePath(path: string): string {
  return path
    .replace(/[^\x21-\x7e]+/g, (part) => encodeURIComponent(part))
    .replace(/%[0-9a-f]{2}/gi, (code) => code.toUpperCase());
}

function matches(rulePath: string, path: string): boolean {
  const anchored = rulePath.endsWith("$");
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const pattern = encodePath(body)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${pattern}${anchored ? "$" : ""}`).test(path);
}

/** The Disallow rule that blocks a path, or null. The longest rule wins, and Allow wins a tie. */
export function blockingRule(
  robots: RobotsFile,
  agent: string,
  path: string,
): { agent: string; rule: RobotsRule } | null {
  const group = rulesFor(robots, agent);
  if (!group) return null;
  const target = encodePath(path);
  let winner: RobotsRule | null = null;
  for (const rule of group.rules) {
    if (!rule.path || !matches(rule.path, target)) continue;
    const longer = !winner || rule.path.length > winner.path.length;
    const tie = winner !== null && rule.path.length === winner.path.length && rule.allow;
    if (longer || tie) winner = rule;
  }
  return winner && !winner.allow ? { agent: group.agent, rule: winner } : null;
}
