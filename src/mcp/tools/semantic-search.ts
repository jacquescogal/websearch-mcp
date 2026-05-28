import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { RuntimeConfig } from "../../config.js";
import { createSearchPipeline } from "../../search/pipeline.js";
import {
  generateSemanticQuery,
  type GenerateSemanticQueryInput,
  type SemanticQueryResult
} from "../../search/semantic-query.js";
import type { SearchPipeline } from "../../search/types.js";
import { toMcpSearchError, type WebsearchErrorCode, type WebsearchErrorStage } from "../errors.js";
import {
  createSearchLifecycleLogger,
  type SearchLogSink
} from "../logging.js";
import {
  createSearchProgressReporter,
  SEMANTIC_SEARCH_PROGRESS_TOTAL
} from "../progress.js";
import { searchOutputSchema } from "./search-contract.js";

export type SemanticQueryGenerator = (input: GenerateSemanticQueryInput) => Promise<SemanticQueryResult>;

export function createSemanticSearchInputSchema(config: {
  defaultResults: number;
  maxResults: number;
}) {
  return z.object({
    intent: z.string().trim().min(1, "intent must be a non-empty string"),
    n: z
      .number()
      .int("n must be an integer")
      .min(1, "n must be at least 1")
      .max(config.maxResults, `n must be no greater than ${config.maxResults}`)
      .default(config.defaultResults)
  });
}

export function registerSemanticSearchTool(
  server: McpServer,
  config: RuntimeConfig,
  pipeline: SearchPipeline = createSearchPipeline(config),
  queryGenerator: SemanticQueryGenerator = generateSemanticQuery,
  options: {
    logSink?: SearchLogSink;
    now?: () => number;
    requestIdFactory?: () => string;
  } = {}
): void {
  const inputSchema = createSemanticSearchInputSchema({
    defaultResults: config.defaultResults,
    maxResults: config.maxResults
  });

  server.registerTool(
    "semantic_search",
    {
      title: "Semantic Search",
      description: "Search with natural-language intent; the server generates one optimized SearXNG query.",
      inputSchema,
      outputSchema: searchOutputSchema
    },
    async (input, extra) => {
      const progress = createSearchProgressReporter(extra, {
        total: SEMANTIC_SEARCH_PROGRESS_TOTAL
      });
      let fallbackStage: WebsearchErrorStage = "query_generation";
      const logger = createSearchLifecycleLogger({
        query: input.intent,
        requested: input.n,
        requestId: options.requestIdFactory?.(),
        now: options.now,
        sink: options.logSink,
        tool: "semantic_search"
      });

      try {
        logger.start();
        await progress.notifyStart();
        const generated = await queryGenerator({
          intent: input.intent,
          config
        });
        logger.stage({ stage: "QUERY_GENERATED" });
        await progress.notifyQueryGenerated({
          model: generated.model
        });
        fallbackStage = "search";
        const response = await pipeline(
          {
            query: generated.selectedQuery.query,
            intent: generated.intent,
            n: input.n
          },
          {
            onProgress: async (event) => {
              logger.stage(event);
              await progress.onProgress(event);
            }
          }
        );
        response.meta.semantic = {
          intent: generated.intent,
          generatedQuery: {
            query: generated.selectedQuery.query,
            rationale: generated.selectedQuery.rationale,
            model: generated.model
          }
        };
        await progress.notifyComplete({
          status: response.status,
          counts: response.meta.counts
        });
        logger.complete({
          status: response.status,
          counts: response.meta.counts
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(response)
            }
          ],
          structuredContent: response
        };
      } catch (error) {
        const mcpError = toMcpSearchError(error, fallbackStage);
        const data = mcpError.data as {
          errorCode: WebsearchErrorCode;
          stage: WebsearchErrorStage;
          retryable: boolean;
          safeMessage: string;
        };
        logger.failure(data);
        await progress.notifyFailed({
          failedStage: data.stage,
          errorCode: data.errorCode,
          retryable: data.retryable,
          safeMessage: data.safeMessage
        });
        const errorResponse = {
          schemaVersion: "v1" as const,
          status: "error" as const,
          ...data
        };

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(errorResponse)
            }
          ],
          structuredContent: errorResponse,
          isError: true
        };
      }
    }
  );
}
