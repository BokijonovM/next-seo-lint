# next-seo-lint

Catches SEO mistakes in your Next.js site before you deploy, and gives you the code that fixes them.

```bash
npx next build
npx next-seo-lint
```

It needs Node.js 20.9 or newer. There is nothing to configure, no account and no API key, and it sends no data anywhere.

## What it prints

This is part of the output for [examples/broken-shop](https://github.com/BokijonovM/next-seo-lint/tree/main/examples/broken-shop), a small shop that breaks every rule:

```text
 ERROR  One page has a canonical URL that points to localhost.  bad-canonical
  The canonical tells Google which address to show in results, so a wrong one can replace your page or make Google ignore the hint.

  /blog/glaze-guide  app/blog/glaze-guide/page.tsx
    canonical: http://localhost:3000/blog/glaze-guide

  Fix in app/blog/glaze-guide/page.tsx
  │ alternates: { canonical: "/blog/glaze-guide" },
  Put this in the `metadata` export that this file already has, in place of the same field if there is one.
  If the domain comes from an environment variable, set it before `next build`, also in CI.

  https://next-seo-lint.vercel.app/rules/bad-canonical

…

12 pages checked in your build
1 page skipped, redirects to another page: /shop
1 page skipped, answered with status 404: /products/old-teapot
9 errors, 5 warnings
```

You can try the single-page rules in the [playground](https://next-seo-lint.vercel.app/playground) without installing anything.

## Rules

Each rule comes from official documentation. Its page explains the problem, shows wrong and fixed code, and links to the source.

| Rule | Level | What it catches |
| --- | --- | --- |
| [`noindex-conflict`](https://next-seo-lint.vercel.app/rules/noindex-conflict) | error | A page that is in your sitemap but tells Google not to index it, or a homepage with noindex. |
| [`robots-blocks-pages`](https://next-seo-lint.vercel.app/rules/robots-blocks-pages) | error | A robots.txt rule that stops Googlebot from reading the homepage or a page in your sitemap. |
| [`bad-canonical`](https://next-seo-lint.vercel.app/rules/bad-canonical) | error | Several canonicals on one page, or a canonical that points to localhost, a preview address, or a page that is missing, redirected or hidden by noindex. |
| [`canonical-all-home`](https://next-seo-lint.vercel.app/rules/canonical-all-home) | error | Two or more pages with their own content that all use the homepage as their canonical URL. |
| [`missing-title`](https://next-seo-lint.vercel.app/rules/missing-title) | error | A page without a &lt;title>, or with an empty one. |
| [`invalid-jsonld`](https://next-seo-lint.vercel.app/rules/invalid-jsonld) | error | JSON-LD that is not valid JSON, or that has no @context or @type. |
| [`jsonld-required-fields`](https://next-seo-lint.vercel.app/rules/jsonld-required-fields) | error | Product, BreadcrumbList, Event, JobPosting or LocalBusiness data without a field that Google lists as required. |
| [`broken-sitemap-url`](https://next-seo-lint.vercel.app/rules/broken-sitemap-url) | error | A sitemap URL that is missing (404), fails with a server error (5xx) or redirects. |
| [`duplicate-title`](https://next-seo-lint.vercel.app/rules/duplicate-title) | warning | Different pages that have exactly the same &lt;title>. |
| [`missing-description`](https://next-seo-lint.vercel.app/rules/missing-description) | warning | A page without a &lt;meta name="description">, or with an empty one. |
| [`broken-og-image`](https://next-seo-lint.vercel.app/rules/broken-og-image) | warning | A page without og:image, or one whose og:image points to localhost or to a file that does not exist. |
| [`ai-search-blocked`](https://next-seo-lint.vercel.app/rules/ai-search-blocked) | warning | A robots.txt that blocks OAI-SearchBot, Claude-SearchBot or PerplexityBot. It never reports blocked training bots such as GPTBot, ClaudeBot or Google-Extended. |

Blocking bots that collect training data, such as GPTBot, ClaudeBot or Google-Extended, is your choice and is never reported.

## Set up CI

```bash
npx next-seo-lint init
```

This adds a `seo` script to `package.json` and a GitHub Actions workflow. It shows the changes first, asks before it writes and never overwrites a file.

In a workflow you already have, add one step after the build:

```yaml
- run: npm ci
- run: npm run build
- run: npx next-seo-lint
```

| Exit code | Meaning |
| --- | --- |
| 0 | No errors. There may be warnings. |
| 1 | At least one error was found. |
| 2 | The check could not run, for example because there is no build. |

## Options

| Option | What it does |
| --- | --- |
| `--url <url>` | Checks a site that is already running or deployed, instead of the current build. |
| `--json` | Prints the report as JSON, with a fix for every file, so a script or coding agent can use it. |
| `--max-pages <n>` | Checks at most this many pages. The default is 200. |
| `--ignore <rule>` | Turns a rule off. You can use it more than once. |

To keep settings in the project, create `seo-lint.config.json` next to `package.json`. Every field is optional:

```json
{
  "rules": {
    "ai-search-blocked": "off",
    "missing-description": "error"
  },
  "ignorePaths": ["/admin/**"]
}
```

A rule can be `error`, `warning` or `off`.

## What it does not do

- It gives no score, no advice on keywords or title length, and no promise about rankings.
- It does not change your code. You paste the fixes.
- It reads the HTML that the server sends. It does not see anything that only appears after JavaScript runs.
- It finds dynamic pages through your sitemap and links. A page that neither mentions is not checked.
- It does not open links or images on other domains during a check of your build.
- When the server cannot start, or with `output: "export"`, it reads the built HTML files. It then lists the routes it could not check, and it cannot see headers or redirects.
- It does not read compressed sitemaps (`.xml.gz`).

Found a false alarm? That is a bug, so please [report it](https://github.com/BokijonovM/next-seo-lint/issues).

## Development

You need Node.js 22.18 or newer and pnpm.

```bash
pnpm install
pnpm build
pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e
```

`packages/next-seo-lint` holds the tool, `apps/site` the website, and `examples` the two shops that the tests run on.

## License

[MIT](https://github.com/BokijonovM/next-seo-lint/blob/main/LICENSE). This project is not affiliated with Vercel or with the `next-seo` package.
