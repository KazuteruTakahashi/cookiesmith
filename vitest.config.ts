import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          environment: "node",
          include: ["test/**/*.test.ts"],
          exclude: ["test/browser/**", "test/**/*.browser.test.ts"],
        },
      },
      {
        test: {
          name: "browser",
          environment: "jsdom",
          include: ["test/browser/**/*.test.ts", "test/**/*.browser.test.ts"],
        },
      },
    ],
    typecheck: {
      enabled: true,
      include: ["test/**/*.test-d.ts"],
    },
    coverage: {
      provider: "v8",
      include: ["src/**"],
      reporter: ["text", "lcov"],
      thresholds: {
        "src/core/**": { statements: 100, branches: 100, functions: 100, lines: 100 },
        "src/{web,node,browser,universal}/**": { statements: 90, branches: 90, functions: 90, lines: 90 },
      },
    },
  },
});
