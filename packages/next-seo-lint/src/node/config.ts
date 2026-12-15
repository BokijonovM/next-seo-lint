import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { rules } from "../core/rules/index.js";
import type { LintConfig, RuleId } from "../core/types.js";
import { messageOf, UserError } from "./errors.js";

export const CONFIG_FILE = "seo-lint.config.json";

const ids = rules.map(({ id }) => id);

export function isRuleId(value: string): value is RuleId {
  return (ids as string[]).includes(value);
}

export function unknownRule(value: string): UserError {
  return new UserError(`Unknown rule "${value}". Rules: ${ids.join(", ")}`);
}

/** Reads seo-lint.config.json, if there is one, and adds the rules ignored on the command line. */
export function readConfig(dir: string, ignored: string[]): LintConfig {
  const path = join(dir, CONFIG_FILE);
  const config = existsSync(path) ? validate(parse(readFileSync(path, "utf8"))) : {};
  const rulesOff = Object.fromEntries(
    ignored.map((id) => {
      if (!isRuleId(id)) throw unknownRule(id);
      return [id, "off" as const];
    }),
  );
  return { ...config, rules: { ...config.rules, ...rulesOff } };
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new UserError(`${CONFIG_FILE} is not valid JSON: ${messageOf(error)}`);
  }
}

function validate(value: unknown): LintConfig {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new UserError(`${CONFIG_FILE} must contain an object.`);
  }
  const config: LintConfig = {};
  for (const [key, setting] of Object.entries(value)) {
    if (key === "rules") {
      if (typeof setting !== "object" || setting === null) throw new UserError(`"rules" in ${CONFIG_FILE} must be an object.`);
      for (const [id, level] of Object.entries(setting)) {
        if (!isRuleId(id)) throw unknownRule(id);
        if (level !== "off" && level !== "warning" && level !== "error") {
          throw new UserError(`"${id}" in ${CONFIG_FILE} must be "error", "warning" or "off".`);
        }
        (config.rules ??= {})[id] = level;
      }
    } else if (key === "ignorePaths") {
      if (!Array.isArray(setting) || !setting.every((path) => typeof path === "string" && path.startsWith("/"))) {
        throw new UserError(`"ignorePaths" in ${CONFIG_FILE} must be a list of paths that start with "/", for example ["/admin/**"].`);
      }
      config.ignorePaths = setting as string[];
    } else if (key !== "$schema") {
      throw new UserError(`Unknown setting "${key}" in ${CONFIG_FILE}. Known settings: rules, ignorePaths.`);
    }
  }
  return config;
}
