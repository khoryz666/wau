/**
 * Builds the Hono application.
 *
 * Intent: separate from the server entry point so tests can call `app.request()` directly with
 * an in-memory database and a fake clock. Errors from services become JSON with a student-readable
 * message; unexpected errors are logged and hidden behind a generic message.
 */
import { Hono } from "hono";
import { compress } from "hono/compress";
import { serveStatic } from "@hono/node-server/serve-static";
import type { Deps } from "./context.js";
import { HttpError } from "./lib/errors.js";
import { apiRoutes } from "./routes/index.js";

export function createApp(deps: Deps) {
  const app = new Hono();

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      if (error.status === 502) console.error(`${c.req.method} ${c.req.path}`, error.code);
      return c.json({ error: { code: error.code, message: error.message } }, error.status);
    }
    console.error(error);
    return c.json(
      {
        error: {
          code: "server_error",
          message: "Something went wrong on our side. Please try again.",
        },
      },
      500,
    );
  });

  app.get("/health", (c) => c.json({ ok: true }));
  app.route("/api", apiRoutes(deps));

  // In production the API also serves the built web app, so one process deploys everything.
  const webDist = deps.config.webDist;
  if (webDist) {
    app.use("/*", compress(), serveStatic({ root: webDist }));
    app.get("*", serveStatic({ root: webDist, path: "index.html" }));
  }
  return app;
}
