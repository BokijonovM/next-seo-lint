export interface Span {
  text: string;
  className: string;
}

const CLASSES: Record<string, string> = {
  "1": "font-bold",
  "2": "text-muted",
  "31": "text-error",
  "32": "text-pass",
  "33": "text-warning",
  "36": "text-accent",
  "41": "bg-error text-surface",
  "43": "bg-warning text-surface",
};

/** Turns terminal colors into spans. Knows only the codes that the CLI prints. */
export function parseAnsi(text: string): Span[][] {
  const active = new Set<string>();
  return text.split("\n").map((line) => {
    const spans: Span[] = [];
    // eslint-disable-next-line no-control-regex
    for (const [index, part] of line.split(/\u001B\[([\d;]*)m/).entries()) {
      if (index % 2 === 0) {
        if (part) spans.push({ text: part, className: [...active].map((code) => CLASSES[code]).join(" ") });
        continue;
      }
      for (const code of part.split(";")) {
        if (code === "22") for (const key of ["1", "2"]) active.delete(key);
        else if (code === "39") for (const key of ["31", "32", "33", "36"]) active.delete(key);
        else if (code === "49") for (const key of ["41", "43"]) active.delete(key);
        else if (code in CLASSES) active.add(code);
      }
    }
    return spans;
  });
}
