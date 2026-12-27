import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Intent: tests run against core's TypeScript source, so they never depend on a stale build.
export default defineConfig({
  resolve: {
    alias: {
      "@wau/core": fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url)),
    },
  },
});
