/**
 * Dependencies shared by every service.
 *
 * Intent: services receive the database, configuration, clock and AI resolver explicitly, so
 * tests can freeze time and swap the AI for a fake without monkey-patching modules.
 */
import { OfflineGenerator, type AiMode, type Generator } from "@wau/core";
import { AnthropicGenerator } from "./ai/anthropicGenerator.js";
import { loadApiKey } from "./auth/keyVault.js";
import type { Config } from "./config.js";
import type { Db } from "./db/database.js";

export interface Ai {
  generator: Generator;
  mode: AiMode;
}

export interface Deps {
  db: Db;
  config: Config;
  now: () => Date;
  /** Chooses the generator for a user: their own key, the hosted key, or offline. */
  aiFor: (userId: string) => Ai;
}

export function makeDeps(db: Db, config: Config, now: () => Date = () => new Date()): Deps {
  const offline = new OfflineGenerator();
  return {
    db,
    config,
    now,
    aiFor(userId) {
      const ownKey = loadApiKey(db, config.secret, userId);
      if (ownKey) return { generator: new AnthropicGenerator(ownKey, config.models), mode: "byok" };
      if (config.anthropicApiKey) {
        return {
          generator: new AnthropicGenerator(config.anthropicApiKey, config.models),
          mode: "hosted",
        };
      }
      return { generator: offline, mode: "offline" };
    },
  };
}

/** What the UI shows about where content comes from. */
export function aiModeLabel(mode: AiMode): string {
  return { hosted: "Wau AI", byok: "Your own key", offline: "Offline draft mode" }[mode];
}
