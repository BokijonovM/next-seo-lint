/** Finds the first syntax error in a JSON text and describes it in plain words. */

export interface JsonProblem {
  index: number;
  message: string;
  /** Only raw line breaks or tabs inside strings, which some parsers accept. */
  onlyControlCharacters: boolean;
}

class Failure {
  constructor(
    readonly index: number,
    readonly message: string,
  ) {}
}

export function diagnoseJson(text: string): JsonProblem | null {
  try {
    JSON.parse(text);
    return null;
  } catch {
    // Described below, because engines word their errors differently.
  }
  if (text.trim() === "") return { index: 0, message: "the script is empty", onlyControlCharacters: false };

  const strict = scan(text, false);
  const lenient = scan(text, true);
  return {
    index: strict?.index ?? 0,
    message: strict?.message ?? "the text is not valid JSON",
    onlyControlCharacters: strict !== null && lenient === null,
  };
}

/** Fixes mistakes whose meaning is clear, so the fix can show the page's own data. */
export function repairJson(text: string): unknown {
  const attempts = [
    (value: string) => value,
    (value: string) => outsideStrings(value, (part) => part.replace(/,(\s*[}\]])/g, "$1")),
    (value: string) => value.replace(/&quot;|&#34;|&#x22;/gi, '"').replace(/&amp;/gi, "&"),
  ];
  let current = text;
  for (const attempt of attempts) {
    current = attempt(current);
    try {
      return JSON.parse(current) as unknown;
    } catch {
      // Try the next repair.
    }
  }
  return undefined;
}

function outsideStrings(text: string, change: (part: string) => string): string {
  // Commas and the bracket after them can only be separated by whitespace, so strings stay whole.
  return text
    .split(/("(?:[^"\\]|\\.)*")/)
    .map((part, index) => (index % 2 === 1 ? part : change(part)))
    .join("");
}

function scan(text: string, allowControl: boolean): Failure | null {
  let i = 0;
  const fail = (message: string, index = i) => new Failure(index, message);
  const space = () => {
    while (/[ \t\r\n]/.test(text[i] ?? "")) i++;
  };

  function string(): void {
    const start = i++;
    for (; i < text.length; i++) {
      const char = text[i] ?? "";
      if (char === '"') {
        i++;
        return;
      }
      if (char === "\\") {
        const escape = /^\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/.exec(text.slice(i, i + 6));
        if (!escape) throw fail("a backslash in a text value is not a valid escape");
        i += escape[0].length - 1;
      } else if (char < " " && !allowControl) {
        throw fail("a text value contains a raw line break or tab");
      }
    }
    throw fail("a text value is never closed with a quote", start);
  }

  function value(): void {
    space();
    const char = text[i];
    if (char === undefined) throw fail("the JSON ends too early");
    if (char === '"') return string();
    if (char === "{") return list("}", true);
    if (char === "[") return list("]", false);
    const rest = text.slice(i);
    const literal = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w.])/.exec(rest);
    if (literal) {
      i += literal[0].length;
      return;
    }
    if (/^&quot;/i.test(rest)) throw fail("quotes are HTML-escaped as &quot;");
    if (char === "'") throw fail("text uses single quotes; JSON needs double quotes");
    if (/^(undefined|NaN)/.test(rest)) throw fail("a value is undefined or NaN, which JSON does not allow");
    throw fail("a value is not valid JSON");
  }

  function list(close: string, object: boolean): void {
    i++;
    space();
    if (text[i] === close) {
      i++;
      return;
    }
    for (;;) {
      space();
      if (text[i] === close) throw fail(`there is a comma before the closing ${close}`);
      if (object) {
        if (text[i] === undefined) throw fail("the JSON ends too early");
        if (/^&quot;/i.test(text.slice(i))) throw fail("quotes are HTML-escaped as &quot;");
        if (text[i] !== '"') throw fail("a property name is not in double quotes");
        string();
        space();
        if (text[i] !== ":") throw fail("a colon is missing after a property name");
        i++;
      }
      value();
      space();
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === close) {
        i++;
        return;
      }
      if (text[i] === undefined) throw fail(`a closing ${close} is missing`);
      throw fail("a comma is missing, or a quote inside a text value is not escaped");
    }
  }

  try {
    value();
    space();
    if (i < text.length) throw fail("there is extra text after the JSON");
    return null;
  } catch (error) {
    if (error instanceof Failure) return error;
    throw error;
  }
}

/** The text around an error, on one line, for showing to a person. */
export function excerpt(text: string, index: number): string {
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + 20);
  const middle = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${middle}${end < text.length ? "…" : ""}`;
}
