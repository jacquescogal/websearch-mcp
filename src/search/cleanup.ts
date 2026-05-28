import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ZodError } from "zod";

import type { RuntimeConfig } from "../config.js";
import { cleanupDeveloperInstructions } from "../prompts/cleanup.js";
import { cleanupDecisionSchema, type CleanupDecision } from "./cleanup-schema.js";
import type {
  CleanupFilteredSummary,
  CleanupMetadata,
  CleanupResult,
  CrawledCandidate,
  FilteredCleanupDecision
} from "./types.js";

export type OpenAICleanupClient = {
  responses: {
    parse: (body: unknown, options?: { timeout?: number; signal?: AbortSignal }) => Promise<{
      output_parsed?: unknown;
    }>;
  };
};

export type CleanupCandidatesInput = {
  query: string;
  intent?: string;
  candidates: CrawledCandidate[];
  config: RuntimeConfig;
  client?: OpenAICleanupClient;
};

export class CleanupConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanupConfigurationError";
  }
}

export class CleanupInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanupInvariantError";
  }
}

export class CleanupModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanupModelError";
  }
}

export async function cleanupCandidates(input: CleanupCandidatesInput): Promise<CleanupResult> {
  const model = requireOpenAiConfig(input.config);
  const client = input.client ?? createOpenAiClient(input.config);
  const signal = AbortSignal.timeout(input.config.openaiTimeoutMs);

  let parsed: CleanupDecision;
  try {
    const response = await client.responses.parse(
      {
        model,
        instructions: cleanupDeveloperInstructions,
        input: JSON.stringify({
          query: input.query,
          intent: input.intent,
          excerptLimit: input.config.cleanExcerptMaxChars,
          candidates: input.candidates.map(toModelCandidate)
        }),
        text: {
          format: zodTextFormat(cleanupDecisionSchema, "cleanup_decision")
        },
        max_output_tokens: input.config.openaiMaxOutputTokens
      },
      {
        timeout: input.config.openaiTimeoutMs,
        signal
      }
    );
    parsed = cleanupDecisionSchema.parse(response.output_parsed);
  } catch (error) {
    if (error instanceof CleanupConfigurationError || error instanceof CleanupInvariantError) {
      throw error;
    }
    if (error instanceof ZodError) {
      throw new CleanupInvariantError("cleanup model returned invalid structured output");
    }
    if (signal.aborted) {
      throw new CleanupModelError("OpenAI cleanup timed out");
    }
    throw new CleanupModelError(`OpenAI cleanup failed: ${sanitizeError(error)}`);
  }

  const normalized = normalizeCleanupDecision(parsed);
  validateCleanupDecision(normalized, input.candidates, input.config, input.intent);

  return {
    retained: normalized.retained,
    filtered: normalized.filtered,
    metadata: {
      status: "cleaned",
      model,
      retainedCount: normalized.retained.length,
      filteredSummary: summarizeFiltered(normalized.filtered)
    }
  };
}

function normalizeCleanupDecision(decision: CleanupDecision): CleanupResult {
  return {
    retained: decision.retained.map((retained) => ({
      candidateId: retained.candidateId,
      ...(retained.answerSnippet ? { answerSnippet: retained.answerSnippet } : {}),
      evidenceExcerpt: retained.evidenceExcerpt,
      citationUrl: retained.citationUrl,
      qualityScore: retained.qualityScore,
      ...(retained.intentMatch ? { intentMatch: retained.intentMatch } : {}),
      reason: retained.reason
    })),
    filtered: decision.filtered,
    metadata: {
      status: "cleaned",
      model: "",
      retainedCount: decision.retained.length,
      filteredSummary: summarizeFiltered(decision.filtered)
    }
  };
}

function requireOpenAiConfig(config: RuntimeConfig): string {
  if (!config.openaiApiKey) {
    throw new CleanupConfigurationError("OPENAI_API_KEY is required for OpenAI cleanup");
  }
  if (!config.openaiNoiseModel) {
    throw new CleanupConfigurationError("WEBSEARCH_OPENAI_NOISE_MODEL is required for OpenAI cleanup");
  }
  return config.openaiNoiseModel;
}

function createOpenAiClient(config: RuntimeConfig): OpenAICleanupClient {
  return new OpenAI({
    apiKey: config.openaiApiKey,
    timeout: config.openaiTimeoutMs,
    maxRetries: 0
  }) as unknown as OpenAICleanupClient;
}

function toModelCandidate(candidate: CrawledCandidate) {
  return {
    candidateId: candidate.candidateId,
    title: candidate.title,
    url: candidate.url,
    status: candidate.status,
    failureReason: candidate.failureReason,
    httpStatus: candidate.httpStatus,
    markdown: candidate.markdownWithCitations ?? candidate.markdown ?? "", // required model input; do not log
    referencesMarkdown: candidate.referencesMarkdown
  };
}

function validateCleanupDecision(
  decision: CleanupResult,
  candidates: CrawledCandidate[],
  config: RuntimeConfig,
  intent?: string
): void {
  const candidatesById = new Map(candidates.map((candidate) => [candidate.candidateId, candidate]));
  const retainedIds = new Set<string>();
  const filteredIds = new Set<string>();

  for (const retained of decision.retained) {
    const candidate = candidatesById.get(retained.candidateId);
    if (!candidate) {
      throw new CleanupInvariantError(`unknown candidate ID in retained results: ${retained.candidateId}`);
    }
    if (retainedIds.has(retained.candidateId)) {
      throw new CleanupInvariantError(`duplicate retained candidate ID: ${retained.candidateId}`);
    }
    if (retained.evidenceExcerpt.length > config.cleanExcerptMaxChars) {
      throw new CleanupInvariantError(
        `evidence excerpt for ${retained.candidateId} exceeds WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS`
      );
    }
    if (candidate.failureReason === "restricted") {
      throw new CleanupInvariantError(`restricted candidate cannot be retained: ${retained.candidateId}`);
    }
    if (retained.citationUrl !== candidate.url) {
      throw new CleanupInvariantError(`citation URL must match candidate URL for ${retained.candidateId}`);
    }
    if (intent && !retained.answerSnippet) {
      throw new CleanupInvariantError(`intent-aware retained result requires answerSnippet for ${retained.candidateId}`);
    }
    if (intent && !retained.intentMatch) {
      throw new CleanupInvariantError(`intent-aware retained result requires intentMatch for ${retained.candidateId}`);
    }
    if (
      intent &&
      retained.intentMatch === "low" &&
      !/\b(partial|diagnostic)\b/i.test(retained.reason)
    ) {
      throw new CleanupInvariantError(
        `low intent-match retained result requires partial or diagnostic reason for ${retained.candidateId}`
      );
    }
    retainedIds.add(retained.candidateId);
  }

  for (const filtered of decision.filtered) {
    if (!candidatesById.has(filtered.candidateId)) {
      throw new CleanupInvariantError(`unknown candidate ID in filtered results: ${filtered.candidateId}`);
    }
    if (filteredIds.has(filtered.candidateId)) {
      throw new CleanupInvariantError(`duplicate filtered candidate ID: ${filtered.candidateId}`);
    }
    filteredIds.add(filtered.candidateId);
  }

  for (const candidateId of retainedIds) {
    if (filteredIds.has(candidateId)) {
      throw new CleanupInvariantError(`retained and filtered overlap for candidate ID: ${candidateId}`);
    }
  }
}

function summarizeFiltered(filtered: FilteredCleanupDecision[]): CleanupFilteredSummary {
  const byReason: CleanupFilteredSummary["byReason"] = {};
  for (const item of filtered) {
    byReason[item.reasonCode] = (byReason[item.reasonCode] ?? 0) + 1;
  }
  return {
    total: filtered.length,
    byReason
  };
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "unknown OpenAI error";
}
