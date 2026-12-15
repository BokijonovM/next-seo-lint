import { expect, it } from "vitest";
import { crawl } from "../../src/node/crawl.js";
import type { Answer, Reader } from "../../src/node/readers.js";

/** The homepage links to ten sections with ten pages each; answers arrive in random order. */
const reader: Reader = {
  async get(path) {
    await new Promise((done) => setTimeout(done, Math.random() * 8));
    const depth = path.split("/").filter(Boolean).length;
    const base = path === "/" ? "" : path;
    const links = depth < 2 ? Array.from({ length: 10 }, (_, index) => `<a href="${base}/${index}">x</a>`) : [];
    const status = path.endsWith(".txt") || path.endsWith(".xml") ? 404 : 200;
    return { status, contentType: "text/html", headers: {}, body: `<title>${path}</title>${links.join("")}` } as Answer;
  },
};

it("checks the same pages in every run when there is a page limit", async () => {
  const run = async () => {
    const { site } = await crawl({
      reader,
      servedOrigin: "http://localhost:3000",
      homePath: "/",
      basePath: "",
      seeds: [],
      maxPages: 40,
      concurrency: 8,
      requestOtherHosts: false,
    });
    return site.pages.map(({ path }) => path);
  };
  const first = await run();
  expect(first).toHaveLength(40);
  for (let count = 0; count < 5; count++) expect(await run()).toEqual(first);
});
