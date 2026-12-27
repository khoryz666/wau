import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Intent: the web app imports pure helpers from @wau/core source directly, and talks to the API
// through a dev proxy so cookies stay same-origin (no CORS setup needed in development).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@wau/core": fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8787" },
  },
  test: {
    environment: "jsdom",
  },
});
