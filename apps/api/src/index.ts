/**
 * Server entry point: load config, open the database, start listening.
 */
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { makeDeps } from "./context.js";
import { openDatabase } from "./db/database.js";
import { failStaleJobs } from "./services/build.js";

const config = loadConfig();
const db = openDatabase(config.dbPath);
const deps = makeDeps(db, config);
failStaleJobs(deps);

serve({ fetch: createApp(deps).fetch, port: config.port }, (info) => {
  const mode = config.anthropicApiKey ? "hosted AI" : "offline draft mode (no ANTHROPIC_API_KEY)";
  console.log(`Wau API on http://localhost:${info.port} using ${mode}`);
});
