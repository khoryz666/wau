/**
 * Builds the right model client for a reference and the credentials available.
 *
 * Intent: the single place that maps a provider name to a class. Hosted AI uses the server's
 * provider keys and the per-job model references from config. A student's own key (BYOK) replaces
 * the provider and model for every job with theirs, because they pay for it and chose it.
 */
import { AnthropicModel } from "./anthropicModel.js";
import type { AiJob, ModelRef, ProviderAccess, StructuredModel } from "./models.js";
import { OpenAiCompatibleModel } from "./openaiCompatibleModel.js";

export const AI_JOBS: AiJob[] = ["map", "bites", "quiz", "grade"];

export function buildModel(ref: ModelRef, access: ProviderAccess): StructuredModel {
  switch (ref.provider) {
    case "anthropic":
      return new AnthropicModel(ref, access.apiKey);
    case "openai-compatible":
      if (!access.baseUrl) throw new Error("The openai-compatible provider needs a base URL.");
      return new OpenAiCompatibleModel(ref, access.apiKey, access.baseUrl, access.fetch);
  }
}

export function modelsFor(
  refs: Record<AiJob, ModelRef>,
  accessFor: (ref: ModelRef) => ProviderAccess,
) {
  return Object.fromEntries(
    AI_JOBS.map((job) => [job, buildModel(refs[job], accessFor(refs[job]))]),
  ) as Record<AiJob, StructuredModel>;
}
