import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ZodError } from "zod";

import type { RuntimeConfig } from "../config.js";
import { semanticQueryDeveloperInstructions } from "../prompts/semantic-query.js";
import {
  semanticQueryDecisionSchema,
  type SemanticQueryDecision
} from "./semantic-query-schema.js";

export type OpenAISemanticQueryClient = {
  responses: {
    parse: (body: unknown, options?: { timeout?: number; signal?: AbortSignal }) => Promise<{
      output_parsed?: unknown;
    }>;
  };
};

export type GenerateSemanticQueryInput = {
  intent: string;
  config: RuntimeConfig;
  client?: OpenAISemanticQueryClient;
};

export type SemanticQueryResult = {
  intent: string;
  selectedQuery: {
    query: string;
    rationale: string;
  };
  rejectedQueries: Array<{
    query: string;
    rationale: string;
  }>;
  model: string;
};

export class SemanticQueryConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SemanticQueryConfigurationError";
  }
}

export class SemanticQueryInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SemanticQueryInvariantError";
  }
}

export class SemanticQueryModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SemanticQueryModelError";
  }
}

export async function generateSemanticQuery(input: GenerateSemanticQueryInput): Promise<SemanticQueryResult> {
  const intent = input.intent.trim();
  if (intent.length === 0) {
    throw new SemanticQueryConfigurationError("intent must be a non-empty string");
  }

  const model = requireOpenAiConfig(input.config);
  const client = input.client ?? createOpenAiClient(input.config);
  const signal = AbortSignal.timeout(input.config.openaiTimeoutMs);

  let parsed: SemanticQueryDecision;
  try {
    const response = await client.responses.parse(
      {
        model,
        instructions: semanticQueryDeveloperInstructions,
        input: JSON.stringify({ intent }),
        text: {
          format: zodTextFormat(semanticQueryDecisionSchema, "semantic_query_decision")
        },
        max_output_tokens: input.config.openaiMaxOutputTokens
      },
      {
        timeout: input.config.openaiTimeoutMs,
        signal
      }
    );
    parsed = semanticQueryDecisionSchema.parse(response.output_parsed);
  } catch (error) {
    if (error instanceof SemanticQueryConfigurationError || error instanceof SemanticQueryInvariantError) {
      throw error;
    }
    if (error instanceof ZodError) {
      throw new SemanticQueryInvariantError("semantic query model returned invalid structured output");
    }
    if (signal.aborted) {
      throw new SemanticQueryModelError("OpenAI semantic query generation timed out");
    }
    throw new SemanticQueryModelError(`OpenAI semantic query generation failed: ${sanitizeError(error)}`);
  }

  return {
    intent,
    selectedQuery: parsed.selectedQuery,
    rejectedQueries: parsed.rejectedQueries,
    model
  };
}

function requireOpenAiConfig(config: RuntimeConfig): string {
  if (!config.openaiApiKey) {
    throw new SemanticQueryConfigurationError("OPENAI_API_KEY is required for semantic query generation");
  }
  const model = config.openaiQueryModel ?? config.openaiRerankModel;
  if (!model) {
    throw new SemanticQueryConfigurationError(
      "WEBSEARCH_OPENAI_QUERY_MODEL or WEBSEARCH_OPENAI_RERANK_MODEL is required for semantic query generation"
    );
  }
  return model;
}

function createOpenAiClient(config: RuntimeConfig): OpenAISemanticQueryClient {
  return new OpenAI({
    apiKey: config.openaiApiKey,
    timeout: config.openaiTimeoutMs,
    maxRetries: 0
  }) as unknown as OpenAISemanticQueryClient;
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "unknown OpenAI error";
}
