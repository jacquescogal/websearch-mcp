import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";

import type { RuntimeConfig } from "../config.js";
import { rerankDeveloperInstructions } from "../prompts/rerank.js";
import { rankingDecisionSchema, type RankingDecision } from "./rerank-schema.js";
import type { RejectedCandidate, RerankedCandidate, RerankMetadata, SearchCandidate } from "./types.js";

export type OpenAIRerankClient = {
  responses: {
    parse: (body: unknown, options?: { timeout?: number; signal?: AbortSignal }) => Promise<{
      output_parsed?: unknown;
    }>;
  };
};

export type RerankCandidatesInput = {
  query: string;
  intent?: string;
  candidates: SearchCandidate[];
  config: RuntimeConfig;
  client?: OpenAIRerankClient;
};

export type RerankResult = {
  selected: RerankedCandidate[];
  rejected: RejectedCandidate[];
  metadata: RerankMetadata;
};

export class RerankConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RerankConfigurationError";
  }
}

export class RerankInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RerankInvariantError";
  }
}

export class RerankModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RerankModelError";
  }
}

export async function rerankCandidates(input: RerankCandidatesInput): Promise<RerankResult> {
  const model = requireOpenAiConfig(input.config);
  const client = input.client ?? createOpenAiClient(input.config);
  const signal = AbortSignal.timeout(input.config.openaiTimeoutMs);

  let parsed: RankingDecision;
  try {
    const response = await client.responses.parse(
      {
        model,
        instructions: rerankDeveloperInstructions,
        input: JSON.stringify({
          query: input.query,
          intent: input.intent,
          candidates: input.candidates.map(toModelCandidate)
        }),
        text: {
          format: zodTextFormat(rankingDecisionSchema, "ranking_decision")
        },
        max_output_tokens: input.config.openaiMaxOutputTokens
      },
      {
        timeout: input.config.openaiTimeoutMs,
        signal
      }
    );
    parsed = rankingDecisionSchema.parse(response.output_parsed);
  } catch (error) {
    if (error instanceof RerankInvariantError || error instanceof RerankConfigurationError) {
      throw error;
    }
    if (signal.aborted) {
      throw new RerankModelError("OpenAI rerank timed out");
    }
    throw new RerankModelError(`OpenAI rerank failed: ${sanitizeError(error)}`);
  }

  validateRankingDecision(parsed, input.candidates);

  const selected = [...parsed.selected].sort((left, right) => left.rank - right.rank);
  const rejected = parsed.rejected;

  return {
    selected,
    rejected,
    metadata: {
      status: "ranked",
      model,
      candidateCount: input.candidates.length,
      selected,
      rejected
    }
  };
}

function requireOpenAiConfig(config: RuntimeConfig): string {
  if (!config.openaiApiKey) {
    throw new RerankConfigurationError("OPENAI_API_KEY is required for OpenAI reranking");
  }
  if (!config.openaiRerankModel) {
    throw new RerankConfigurationError("WEBSEARCH_OPENAI_RERANK_MODEL is required for OpenAI reranking");
  }
  return config.openaiRerankModel;
}

function createOpenAiClient(config: RuntimeConfig): OpenAIRerankClient {
  return new OpenAI({
    apiKey: config.openaiApiKey,
    timeout: config.openaiTimeoutMs,
    maxRetries: 0
  }) as unknown as OpenAIRerankClient;
}

function toModelCandidate(candidate: SearchCandidate) {
  return {
    candidateId: candidate.candidateId,
    title: candidate.title,
    url: candidate.url,
    snippet: candidate.snippet,
    position: candidate.position,
    source: candidate.source
  };
}

function validateRankingDecision(decision: RankingDecision, candidates: SearchCandidate[]): void {
  const knownIds = new Set(candidates.map((candidate) => candidate.candidateId));
  const selectedIds = new Set<string>();
  const rejectedIds = new Set<string>();

  for (const selected of decision.selected) {
    if (!knownIds.has(selected.candidateId)) {
      throw new RerankInvariantError(`unknown candidate ID in selected results: ${selected.candidateId}`);
    }
    if (selectedIds.has(selected.candidateId)) {
      throw new RerankInvariantError(`duplicate selected candidate ID: ${selected.candidateId}`);
    }
    selectedIds.add(selected.candidateId);
  }

  const ranks = decision.selected.map((selected) => selected.rank).sort((left, right) => left - right);
  for (let index = 0; index < ranks.length; index += 1) {
    if (ranks[index] !== index + 1) {
      throw new RerankInvariantError("selected candidates must have contiguous ranks starting at 1");
    }
  }

  for (const rejected of decision.rejected) {
    if (!knownIds.has(rejected.candidateId)) {
      throw new RerankInvariantError(`unknown candidate ID in rejected results: ${rejected.candidateId}`);
    }
    if (rejectedIds.has(rejected.candidateId)) {
      throw new RerankInvariantError(`duplicate rejected candidate ID: ${rejected.candidateId}`);
    }
    rejectedIds.add(rejected.candidateId);
  }

  for (const candidateId of selectedIds) {
    if (rejectedIds.has(candidateId)) {
      throw new RerankInvariantError(`selected and rejected overlap for candidate ID: ${candidateId}`);
    }
  }
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "unknown OpenAI error";
}
