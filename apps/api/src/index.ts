/**
 * Server entry point: load .env and config, open the database, start listening.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { hostedAvailable, loadConfig } from "./config.js";
import { formatModelRef } from "./ai/models.js";
import { makeDeps } from "./context.js";
import { openDatabase } from "./db/database.js";
import { failStaleJobs } from "./services/build.js";

// The repository root from both src/ and dist/. Variables already set in the environment win.
const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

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
