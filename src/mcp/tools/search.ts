import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { RuntimeConfig } from "../../config.js";
import { createSearchPipeline } from "../../search/pipeline.js";
import type { SearchInput, SearchPipeline } from "../../search/types.js";
import { toMcpSearchError, type WebsearchErrorCode, type WebsearchErrorStage } from "../errors.js";
import {
  createSearchLifecycleLogger,
  type SearchLogSink
} from "../logging.js";
import { createSearchProgressReporter, notifySearchStart } from "../progress.js";
import { searchOutputSchema } from "./search-contract.js";

export { notifySearchStart } from "../progress.js";
export type { SearchInput } from "../../search/types.js";

export function createSearchInputSchema(config: {
  defaultResults: number;
  maxResults: number;
}) {
  return z.object({
    query: z.string().trim().min(1, "query must be a non-empty string"),
    intent: z.string().trim().min(1, "intent must be a non-empty string").optional(),
    n: z
      .number()
      .int("n must be an integer")
      .min(1, "n must be at least 1")
      .max(config.maxResults, `n must be no greater than ${config.maxResults}`)
      .default(config.defaultResults)
  });
}

export function registerSearchTool(
  server: McpServer,
  config: RuntimeConfig,
  pipeline: SearchPipeline = createSearchPipeline(config),
  options: {
    logSink?: SearchLogSink;
    now?: () => number;
    requestIdFactory?: () => string;
  } = {}
): void {
  const inputSchema = createSearchInputSchema({
    defaultResults: config.defaultResults,
    maxResults: config.maxResults
  });

  server.registerTool(
    "search",
    {
      title: "Search",
      description: "Search the web through the configured local SearXNG service.",
      inputSchema,
      outputSchema: searchOutputSchema
    },
    async (input, extra) => {
      const progress = createSearchProgressReporter(extra);
      const logger = createSearchLifecycleLogger({
        query: input.query,
        requested: input.n,
        requestId: options.requestIdFactory?.(),
        now: options.now,
        sink: options.logSink
      });

      try {
        logger.start();
        await progress.notifyStart();
        const response = await pipeline(input, {
          onProgress: async (event) => {
            logger.stage(event);
            await progress.onProgress(event);
          }
        });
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
        const mcpError = toMcpSearchError(error, "search");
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
