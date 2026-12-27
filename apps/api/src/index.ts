/**
 * Server entry point: load config, open the database, start listening.
 */
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { hostedAvailable, loadConfig } from "./config.js";
import { formatModelRef } from "./ai/models.js";
import { makeDeps } from "./context.js";
import { openDatabase } from "./db/database.js";
import { failStaleJobs } from "./services/build.js";

const config = loadConfig();
const db = openDatabase(config.dbPath);
const deps = makeDeps(db, config);
failStaleJobs(deps);

serve({ fetch: createApp(deps).fetch, port: config.port }, (info) => {
  const models = Object.entries(config.models)
    .map(([job, ref]) => `${job}=${formatModelRef(ref)}`)
    .join(", ");
  const mode = hostedAvailable(config)
    ? `hosted AI (${models})`
    : "offline draft mode (no provider keys set)";
  console.log(`Wau API on http://localhost:${info.port} using ${mode}`);
});
