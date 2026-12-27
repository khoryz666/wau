import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Intent: the web app imports pure helpers from @wau/core source directly, and talks to the API
// through a dev proxy so cookies stay same-origin (no CORS setup needed in development).
const demo = process.env.VITE_DEMO === "true";

const googleFonts = {
  name: "demo-google-fonts",
  transformIndexHtml: (html: string) =>
    html.replace(
      "</head>",
      '    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@700;800&display=swap" />\n  </head>',
    ),
};

export default defineConfig({
  plugins: demo ? [react(), googleFonts] : [react()],
  resolve: {
    alias: {
      "@wau/core": fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url)),
      // The in-browser demo backend is only bundled into the demo build.
      "@wau/demo": fileURLToPath(
        new URL(demo ? "./src/lib/demo.ts" : "./src/lib/demoStub.ts", import.meta.url),
      ),
    },
  },
  server: {
    port: 5173,
    // The demo build imports the sample course from /examples at the repository root.
    fs: { allow: ["../.."] },
    proxy: { "/api": "http://localhost:8787" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
  },
});
