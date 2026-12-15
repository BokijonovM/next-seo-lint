import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { cli: "src/cli.ts", core: "src/core/index.ts" },
  format: "esm",
  platform: "node",
  target: "node20.9",
  dts: true,
  clean: true,
  // htmlparser2 is bundled, so installing the CLI pulls in nothing else. See THIRD_PARTY_NOTICES.
  deps: { alwaysBundle: [/.*/], onlyBundle: ["htmlparser2", "entities"] },
});
