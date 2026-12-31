/**
 * Dependencies shared by every service, and the choice of AI for each request.
 *
 * Intent: services receive the database, configuration, clock and AI resolver explicitly, so
 * tests can freeze time and swap the AI for a fake. The resolver picks, in order: the student's
 * own key (any provider), the hosted models from config, or the offline generator. It is the only
 * code that knows about providers; services only see the Generator interface.
 */
import { OfflineGenerator, type AiMode, type Generator } from "@wau/core";
import { AiGenerator } from "./ai/aiGenerator.js";
import { type AiJob, type ModelRef } from "./ai/models.js";
import { AI_JOBS, modelsFor } from "./ai/registry.js";
import { loadApiKey } from "./auth/keyVault.js";
import { hostedAvailable, type Config } from "./config.js";
import type { Db } from "./db/database.js";
import { newId } from "./lib/ids.js";
import { publicFetch } from "./lib/publicFetch.js";

export interface Ai {
  generator: Generator;
  mode: AiMode;
}

export interface Deps {
  db: Db;
  config: Config;
  now: () => Date;
  aiFor: (userId: string) => Ai;
}

export function makeDeps(db: Db, config: Config, now: () => Date = () => new Date()): Deps {
  const offline = new OfflineGenerator();
  const hosted = hostedAvailable(config);

  const logUsage =
    (userId: string, mode: "hosted" | "byok") =>
    (job: AiJob, model: string, usage: { inputTokens: number; outputTokens: number }) => {
      db.prepare(
        "INSERT INTO ai_usage (id, user_id, job, model, mode, input_tokens, output_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(
        newId(),
        userId,
        job,
        model,
        mode,
        usage.inputTokens,
        usage.outputTokens,
        now().toISOString(),
      );
    };

  return {
    db,
    config,
    now,
    aiFor(userId) {
      const own = loadApiKey(db, config.secret, userId);
      if (own && own.model && own.baseUrl) {
        // The student's key decides the provider and model for every job.
        const refs = Object.fromEntries(
          AI_JOBS.map((job) => [
            job,
            { provider: own.provider, model: own.model! } satisfies ModelRef,
          ]),
        ) as Record<AiJob, ModelRef>;
        const access = {
          provider: own.provider,
          apiKey: own.apiKey,
          baseUrl: own.baseUrl,
          fetch: config.production ? publicFetch : undefined,
        };
        return {
          generator: new AiGenerator(
            modelsFor(refs, () => access),
            logUsage(userId, "byok"),
          ),
          mode: "byok",
        };
      }
      if (hosted) {
        const models = modelsFor(
          config.models as Record<AiJob, ModelRef>,
          (ref) => config.providers[ref.provider]!,
        );
        return { generator: new AiGenerator(models, logUsage(userId, "hosted")), mode: "hosted" };
      }
      return { generator: offline, mode: "offline" };
    },
  };
}

export function aiModeLabel(mode: AiMode): string {
  return { hosted: "Wau AI", byok: "Your own key", offline: "Offline draft mode" }[mode];
}
