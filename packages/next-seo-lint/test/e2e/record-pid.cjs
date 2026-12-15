const { appendFileSync } = require("node:fs");
const { isMainThread } = require("node:worker_threads");

if (isMainThread && process.env.SEO_LINT_TEST_PIDS) {
  appendFileSync(process.env.SEO_LINT_TEST_PIDS, `${process.pid} ${process.argv.slice(1).join(" ")}\n`);
}
