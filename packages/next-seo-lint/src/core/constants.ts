/** The only place that knows the domain of the docs site. */
export const SITE_URL = "https://next-seo-lint.vercel.app";

export const REPO_URL = "https://github.com/BokijonovM/next-seo-lint";

export function ruleUrl(id: string): string {
  return `${SITE_URL}/rules/${id}`;
}
