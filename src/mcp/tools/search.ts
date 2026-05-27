import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { RuntimeConfig } from "../../config.js";
import { createSearchPipeline } from "../../search/pipeline.js";
import type { SearchInput, SearchPipeline } from "../../search/types.js";
import { notifySearchStart } from "../progress.js";

export { notifySearchStart } from "../progress.js";
export type { SearchInput } from "../../search/types.js";

export function createSearchInputSchema(config: {
  defaultResults: number;
  maxResults: number;
}) {
  return z.object({
    query: z.string().trim().min(1, "query must be a non-empty string"),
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
  pipeline: SearchPipeline = createSearchPipeline(config)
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
      inputSchema
    },
    async (input, extra) => {
      await notifySearchStart(extra);
      const response = await pipeline(input);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(response)
          }
        ],
        structuredContent: response
      };
    }
  );
}
