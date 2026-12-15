export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function list(items: string[], word: "and" | "or" = "and"): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${word} ${items.at(-1) ?? ""}`;
}

/** Cuts at a sentence end when there is one, otherwise at a word. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const sentence = cut.search(/[.!?]\s(?!.*[.!?]\s)/);
  if (sentence > max / 3) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).replace(/[,;:]$/, "")}…`;
}

export function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item);
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return groups;
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/** Indents every line but the first. */
export function indent(text: string, spaces: number): string {
  return text.replace(/\n/g, `\n${" ".repeat(spaces)}`);
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** A value as JavaScript source, in the style Prettier would print it. */
export function toSource(value: unknown, depth = 0): string {
  const pad = "  ".repeat(depth + 1);
  const end = "  ".repeat(depth);
  if (Array.isArray(value)) {
    const inline = `[${value.map((item) => toSource(item)).join(", ")}]`;
    if (value.every((item) => typeof item !== "object" || item === null) && inline.length <= 70) return inline;
    return `[\n${value.map((item) => `${pad}${toSource(item, depth + 1)},\n`).join("")}${end}]`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    return `{\n${entries
      .map(([key, item]) => {
        const name = IDENTIFIER.test(key) ? key : JSON.stringify(key);
        return `${pad}${name}: ${toSource(item, depth + 1)},\n`;
      })
      .join("")}${end}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}
