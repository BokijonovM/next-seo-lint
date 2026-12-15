import { JSON_LD_SCRIPT } from "../fixes.js";
import { diagnoseJson, excerpt, repairJson } from "../json.js";
import { has, isNode } from "../jsonld.js";
import { affected } from "../page.js";
import { groupBy, plural, toSource } from "../text.js";
import type { Fix, PageData, Rule, Severity } from "../types.js";

interface Problem {
  key: string;
  severity: Severity;
  message: (count: number) => string;
  detail: string;
  data: unknown;
}

const subject = (count: number) => (count === 1 ? "One page has" : `${plural(count, "page")} have`);

export const invalidJsonld: Rule = {
  id: "invalid-jsonld",
  severity: "error",
  title: "Structured data cannot be read",
  catches: "JSON-LD that is not valid JSON, or that has no @context or @type.",
  why: "Google skips structured data it cannot parse, so the page cannot get rich results such as prices or star ratings.",
  sources: [
    {
      label: "Search Console Help: Unparsable structured data report",
      url: "https://support.google.com/webmasters/answer/9166415",
    },
    { label: "W3C: JSON-LD 1.1", url: "https://www.w3.org/TR/json-ld11/" },
    {
      label: "Google Search Central: Introduction to structured data",
      url: "https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data",
    },
  ],
  scope: "page",
  check(site) {
    const found = site.pages.flatMap((page) =>
      page.jsonLd.flatMap((text) => {
        const problem = problemOf(text);
        return problem ? [{ page, problem }] : [];
      }),
    );
    return [...groupBy(found, ({ problem }) => problem.key).values()].flatMap((group) => {
      const problem = group[0]?.problem;
      if (!problem) return [];
      const pages = new Map(group.map(({ page, problem: own }) => [page.path, affected(page, own.detail)]));
      const bySource = groupBy(group, ({ page }) => page.source?.file ?? page.route ?? page.path);
      return [
        {
          message: problem.message(pages.size),
          severity: problem.severity,
          pages: [...pages.values()],
          fixes: [...bySource.values()].flatMap(([item]) => (item ? [fixFor(item.page, item.problem)] : [])),
        },
      ];
    });
  },
};

function problemOf(text: string): Problem | null {
  const error = diagnoseJson(text);
  if (error) {
    return {
      key: `syntax ${error.message}`,
      severity: error.onlyControlCharacters ? "warning" : "error",
      message: (count) => `${subject(count)} structured data that is not valid JSON: ${error.message}.`,
      detail: `near: ${excerpt(text, error.index)}`,
      data: repairJson(text),
    };
  }

  const data = JSON.parse(text) as unknown;
  const nodes = (Array.isArray(data) ? data : [data]).filter(isNode);
  if (nodes.length === 0) {
    return Array.isArray(data) && data.length === 0
      ? null
      : {
          key: "not-object",
          severity: "error",
          message: (count) => `${subject(count)} structured data that is not an object.`,
          detail: `found: ${excerpt(text, 0)}`,
          data: undefined,
        };
  }

  // Full IRIs such as "http://schema.org/name" need no @context.
  const needsContext = nodes.some(
    (node) => !has(node, "@context") && Object.keys(node).some((key) => !key.startsWith("@") && !/^https?:/.test(key)),
  );
  if (needsContext) {
    return {
      key: "context",
      severity: "error",
      message: (count) => `${subject(count)} structured data without @context, so its fields have no meaning.`,
      detail: `starts with: ${excerpt(text, 0)}`,
      data: Array.isArray(data) ? data.map(addContext) : addContext(data),
    };
  }

  const untyped = nodes.flatMap((node) => {
    const graph = node["@graph"];
    const items = graph === undefined ? [node] : (Array.isArray(graph) ? graph : [graph]).filter(isNode);
    // An @id can link to a typed description of the same thing elsewhere.
    return items.filter((item) => !has(item, "@type") && !has(item, "@id"));
  });
  if (untyped.length > 0) {
    return {
      key: "type",
      severity: "error",
      message: (count) => `${subject(count)} structured data without @type, so Google cannot tell what it describes.`,
      detail: `starts with: ${excerpt(JSON.stringify(untyped[0]), 0)}`,
      data: undefined,
    };
  }
  return null;
}

function addContext(node: unknown): unknown {
  return isNode(node) ? { "@context": "https://schema.org", ...node } : node;
}

function fixFor(page: PageData, problem: Problem): Fix {
  const data =
    problem.data === undefined
      ? `{\n  "@context": "https://schema.org",\n  "@type": "TODO", // for example "Product" or "BreadcrumbList"\n  // the rest of your data\n}`
      : toSource(problem.data);
  return {
    ...(page.source && { file: page.source.file }),
    language: "tsx",
    code: `const jsonLd = ${data};\n\n${JSON_LD_SCRIPT}`,
    note: "Write the data as a normal object and let JSON.stringify create the JSON, so commas and quotes are always right.",
  };
}
