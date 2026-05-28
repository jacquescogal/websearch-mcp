import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { RuntimeConfig } from "../../config.js";
import { createUrlCrawlPipeline } from "../../search/url-crawl.js";
import type { UrlCrawlPipeline } from "../../search/types.js";
import { toMcpUrlCrawlError, type WebsearchErrorCode, type WebsearchErrorStage } from "../errors.js";
import {
  createCrawlUrlLifecycleLogger,
  type SearchLogSink
} from "../logging.js";
import { createUrlCrawlProgressReporter } from "../progress.js";
import { crawlUrlOutputSchema } from "./crawl-url-contract.js";

export function createCrawlUrlInputSchema() {
  return z.object({
    url: z.string().trim().min(1, "url must be a non-empty string")
  });
}

export function registerCrawlUrlTool(
  server: McpServer,
  config: RuntimeConfig,
  pipeline: UrlCrawlPipeline = createUrlCrawlPipeline(config),
  options: {
    logSink?: SearchLogSink;
    now?: () => number;
    requestIdFactory?: () => string;
  } = {}
): void {
  server.registerTool(
    "crawl_url",
    {
      title: "Crawl URL",
      description: "Crawl and clean a known source URL directly, without search or reranking.",
      inputSchema: createCrawlUrlInputSchema(),
      outputSchema: crawlUrlOutputSchema
    },
    async (input, extra) => {
      const progress = createUrlCrawlProgressReporter(extra);
      const logger = createCrawlUrlLifecycleLogger({
        url: input.url,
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
        const mcpError = toMcpUrlCrawlError(error, "crawl");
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
