import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ZodError } from "zod";

import type { RuntimeConfig } from "../config.js";
import { urlCleanupDeveloperInstructions } from "../prompts/url-cleanup.js";
import { urlCleanupOutputSchema, type UrlCleanupOutput } from "./url-cleanup-schema.js";
import type { CrawledCandidate } from "./types.js";

export type OpenAIUrlCleanupClient = {
  responses: {
    parse: (body: unknown, options?: { timeout?: number; signal?: AbortSignal }) => Promise<{
      output_parsed?: unknown;
    }>;
  };
};

export type CleanupUrlContentInput = {
  url: string;
  crawled: CrawledCandidate;
  config: RuntimeConfig;
  client?: OpenAIUrlCleanupClient;
};

export type UrlCleanupResult = {
  cleanedText: string;
  title?: string;
  metadata: {
    status: "cleaned";
    model: string;
    retainedCount: number;
    filterSummary: UrlCleanupOutput["filterSummary"];
    warnings?: string[];
  };
};

export class UrlCleanupConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UrlCleanupConfigurationError";
  }
}

export class UrlCleanupInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UrlCleanupInvariantError";
  }
}

export class UrlCleanupModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UrlCleanupModelError";
  }
}

export async function cleanupUrlContent(input: CleanupUrlContentInput): Promise<UrlCleanupResult> {
  const model = requireOpenAiConfig(input.config);
  const client = input.client ?? createOpenAiClient(input.config);
  const signal = AbortSignal.timeout(input.config.openaiTimeoutMs);
  const modelInput = toModelInput(input);

  let parsed: UrlCleanupOutput;
  try {
    const response = await client.responses.parse(
      {
        model,
        instructions: urlCleanupDeveloperInstructions,
        input: JSON.stringify(modelInput),
        text: {
          format: zodTextFormat(urlCleanupOutputSchema, "url_cleanup_output")
        },
        max_output_tokens: input.config.openaiMaxOutputTokens
      },
      {
        timeout: input.config.openaiTimeoutMs,
        signal
      }
    );
    parsed = urlCleanupOutputSchema.parse(response.output_parsed);
  } catch (error) {
    if (error instanceof UrlCleanupConfigurationError || error instanceof UrlCleanupInvariantError) {
      throw error;
    }
    if (error instanceof ZodError) {
      throw new UrlCleanupInvariantError("URL cleanup model returned invalid structured output");
    }
    if (signal.aborted) {
      throw new UrlCleanupModelError("OpenAI URL cleanup timed out");
    }
    throw new UrlCleanupModelError(`OpenAI URL cleanup failed: ${sanitizeError(error)}`);
  }

  validateUrlCleanupOutput(parsed);
  const warnings = parsed.warnings?.filter((warning) => warning.trim().length > 0) ?? [];

  return {
    cleanedText: parsed.cleanedText,
    ...(parsed.title ? { title: parsed.title } : {}),
    metadata: {
      status: "cleaned",
      model,
      retainedCount: parsed.cleanedText.trim().length > 0 ? 1 : 0,
      filterSummary: parsed.filterSummary,
      ...(warnings.length > 0 ? { warnings } : {})
    }
  };
}

function requireOpenAiConfig(config: RuntimeConfig): string {
  if (!config.openaiApiKey) {
    throw new UrlCleanupConfigurationError("OPENAI_API_KEY is required for OpenAI URL cleanup");
  }
  if (!config.openaiNoiseModel) {
    throw new UrlCleanupConfigurationError("WEBSEARCH_OPENAI_NOISE_MODEL is required for OpenAI URL cleanup");
  }
  return config.openaiNoiseModel;
}

function createOpenAiClient(config: RuntimeConfig): OpenAIUrlCleanupClient {
  return new OpenAI({
    apiKey: config.openaiApiKey,
    timeout: config.openaiTimeoutMs,
    maxRetries: 0
  }) as unknown as OpenAIUrlCleanupClient;
}

function toModelInput(input: CleanupUrlContentInput) {
  const markdown = input.crawled.markdownWithCitations ?? input.crawled.markdown ?? "";
  return {
    url: input.url,
    title: input.crawled.title,
    crawl: {
      status: input.crawled.status,
      httpStatus: input.crawled.httpStatus,
      durationMs: input.crawled.durationMs,
      attempts: input.crawled.attempts
    },
    sourceText: markdown || input.crawled.cleanedHtml || "",
    sourceTextKind: markdown ? "markdown" : "cleaned_html_fallback"
  };
}

function validateUrlCleanupOutput(output: UrlCleanupOutput): void {
  if (output.status !== "cleaned") {
    throw new UrlCleanupInvariantError("URL cleanup output status must be cleaned");
  }
  if (output.cleanedText.length > 0 && output.cleanedText.trim().length === 0) {
    throw new UrlCleanupInvariantError("URL cleanup cleanedText cannot contain only whitespace");
  }
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "unknown OpenAI error";
}
