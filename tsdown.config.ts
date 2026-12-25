import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    web: "src/web/index.ts",
    node: "src/node/index.ts",
    browser: "src/browser/index.ts",
    universal: "src/universal/index.ts",
  },
  format: ["esm", "cjs"],
  platform: "neutral",
  target: "es2022",
  dts: true,
  fixedExtension: true,
  sourcemap: true,
  clean: true,
  tsconfig: "tsconfig.build.json",
});
