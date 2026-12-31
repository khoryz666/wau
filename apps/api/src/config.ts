/**
 * Runtime configuration, read once from the environment.
 *
 * Intent: one place that says what can be configured and what the defaults are, so behaviour
 * never depends on a stray process.env read deep in the code. Every value has a safe default for
 * local development; production refuses to start without a real encryption secret.
 */
import { createHash } from "node:crypto";
import {
  parseModelRef,
  type AiJob,
  type ModelRef,
  type Provider,
  type ProviderAccess,
} from "./ai/models.js";
import { AI_JOBS } from "./ai/registry.js";

export interface Config {
  port: number;
  dbPath: string;
  production: boolean;
  /** 32-byte key for encrypting saved API keys. */
  secret: Buffer;
  /** Model per job type, as provider:model references. Unset jobs leave hosted AI off. */
  models: Partial<Record<AiJob, ModelRef>>;
  /** Server credentials per provider, for hosted AI. A provider without a key is unavailable. */
  providers: Partial<Record<Provider, ProviderAccess>>;
  adminToken: string;
  /** True behind a reverse proxy that sets X-Forwarded-For; otherwise the header is ignored. */
  trustProxy: boolean;
  webDist: string | null;
}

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

  const models: Partial<Record<AiJob, ModelRef>> = {};
  if (env.WAU_AI_MAP) models.map = parseModelRef(env.WAU_AI_MAP);
  if (env.WAU_AI_BITES) models.bites = parseModelRef(env.WAU_AI_BITES);
  if (env.WAU_AI_QUIZ) models.quiz = parseModelRef(env.WAU_AI_QUIZ);
  if (env.WAU_AI_GRADE) models.grade = parseModelRef(env.WAU_AI_GRADE);

  return {
    port: Number(env.PORT || 8787),
    dbPath: env.WAU_DB_PATH || "./data/wau.sqlite",
    production,
    secret,
    models,
    providers: providersFrom(env),
    trustProxy: env.WAU_TRUST_PROXY === "true",
    adminToken: env.WAU_ADMIN_TOKEN ?? "",
    webDist: env.WAU_WEB_DIST ?? null,
  };
}

function providersFrom(env: NodeJS.ProcessEnv): Partial<Record<Provider, ProviderAccess>> {
  const providers: Partial<Record<Provider, ProviderAccess>> = {};
  if (env.OPENAI_COMPATIBLE_API_KEY && env.OPENAI_COMPATIBLE_BASE_URL) {
    providers["openai-compatible"] = {
      provider: "openai-compatible",
      apiKey: env.OPENAI_COMPATIBLE_API_KEY,
      baseUrl: env.OPENAI_COMPATIBLE_BASE_URL,
    };
  }
  return providers;
}

/** Hosted AI is on only when every job has a configured model and its provider has server credentials. */
export function hostedAvailable(config: Config): boolean {
  return AI_JOBS.every((job) => {
    const ref = config.models[job];
    return Boolean(ref && config.providers[ref.provider]);
  });
}
