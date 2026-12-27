/**
 * Runtime configuration, read once from the environment.
 *
 * Intent: one place that says what can be configured and what the defaults are, so behaviour
 * never depends on a stray process.env read deep in the code. Every value has a safe default for
 * local development; production refuses to start without a real encryption secret.
 */
import { createHash } from "node:crypto";

export interface ModelConfig {
  map: string;
  bites: string;
  quiz: string;
  grade: string;
}

export interface Config {
  port: number;
  dbPath: string;
  production: boolean;
  /** 32-byte key for encrypting saved API keys. */
  secret: Buffer;
  /** Hosted AI key. Empty means offline draft mode for everyone without BYOK. */
  anthropicApiKey: string;
  models: ModelConfig;
  adminToken: string;
  webDist: string | null;
}

const DEFAULT_MODEL = "claude-opus-5-6";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === "production";
  const secretHex = env.WAU_SECRET ?? "";
  if (production && !/^[0-9a-f]{64}$/i.test(secretHex)) {
    throw new Error("WAU_SECRET must be 64 hex characters in production.");
  }
  const secret = /^[0-9a-f]{64}$/i.test(secretHex)
    ? Buffer.from(secretHex, "hex")
    : // Development only: a fixed derived key so saved keys survive restarts.
      createHash("sha256").update("wau-development-secret").digest();

  return {
    port: Number(env.PORT ?? 8787),
    dbPath: env.WAU_DB_PATH ?? "./data/wau.sqlite",
    production,
    secret,
    anthropicApiKey: env.ANTHROPIC_API_KEY ?? "",
    models: {
      map: env.WAU_MODEL_MAP || DEFAULT_MODEL,
      bites: env.WAU_MODEL_BITES || DEFAULT_MODEL,
      quiz: env.WAU_MODEL_QUIZ || DEFAULT_MODEL,
      grade: env.WAU_MODEL_GRADE || DEFAULT_MODEL,
    },
    adminToken: env.WAU_ADMIN_TOKEN ?? "",
    webDist: env.WAU_WEB_DIST ?? null,
  };
}
