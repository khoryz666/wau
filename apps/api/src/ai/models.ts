/**
 * Provider-neutral model layer.
 *
 * Intent: Wau is not bound to any LLM vendor. Every AI job asks a `StructuredModel` for JSON that
 * matches a Zod schema; which vendor and model answer is configuration, per job type (NFR-08).
 * Adding a vendor means writing one class that implements `StructuredModel`. Nothing else in the
 * app changes.
 *
 * A model is named by a reference string "provider:model", for example
 * "anthropic:claude-opus-5-6" or "openai-compatible:some-model". The openai-compatible provider
 * covers every vendor and local server that speaks the widely used chat completions format.
 */
import type { z } from "zod";

export const PROVIDERS = ["anthropic", "openai-compatible"] as const;
export type Provider = (typeof PROVIDERS)[number];

/** The four kinds of AI work. Each can use a different model (docs/business-model.md, cost tiers). */
export type AiJob = "map" | "bites" | "quiz" | "grade";

export interface ModelRef {
  provider: Provider;
  model: string;
}

export function parseModelRef(value: string): ModelRef {
  const at = value.indexOf(":");
  const provider = value.slice(0, at) as Provider;
  const model = value.slice(at + 1).trim();
  if (at <= 0 || !PROVIDERS.includes(provider) || !model) {
    throw new Error(
      `"${value}" is not a model reference. Use provider:model, where provider is one of ${PROVIDERS.join(", ")}.`,
    );
  }
  return { provider, model };
}

export const formatModelRef = (ref: ModelRef) => `${ref.provider}:${ref.model}`;

/** How hard the model should think. Providers map this to their own setting, or ignore it. */
export type Effort = "low" | "medium" | "high";

export interface StructuredRequest<S extends z.ZodType> {
  system: string;
  /** Large stable text (the course notes), sent first so providers can cache it. Optional. */
  cachedPrefix: string | null;
  prompt: string;
  schema: S;
  /** A short name for the schema, used by providers that require one. */
  schemaName: string;
  effort: Effort;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface StructuredResult<T> {
  data: T;
  usage: Usage;
}

export interface StructuredModel {
  readonly ref: ModelRef;
  complete<S extends z.ZodType>(
    request: StructuredRequest<S>,
  ): Promise<StructuredResult<z.infer<S>>>;
}

/** Credentials and endpoint for one provider. */
export interface ProviderAccess {
  provider: Provider;
  apiKey: string;
  /** Required for openai-compatible; ignored by anthropic. */
  baseUrl?: string;
  /** How to reach baseUrl; the default is the global fetch. */
  fetch?: typeof fetch;
}
