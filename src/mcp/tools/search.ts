import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { RuntimeConfig } from "../../config.js";
import { notifySearchStart } from "../progress.js";

export { notifySearchStart } from "../progress.js";

export type SearchInput = {
  query: string;
  n: number;
};

export type SearchResult = {
  rank: number;
  title: string;
  url: string;
  snippet: string;
  source: "deterministic-stub";
};

export type SearchResponse = {
  query: string;
  count: number;
  results: SearchResult[];
  meta: {
    upstream: "none";
    mode: "deterministic";
  };
};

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

export function buildSearchResponse(input: SearchInput): SearchResponse {
  return {
    query: input.query,
    count: input.n,
    results: Array.from({ length: input.n }, (_, index) =>
      buildDeterministicResult(input.query, index + 1)
    ),
    meta: {
      upstream: "none",
      mode: "deterministic"
    }
  };
}

export function registerSearchTool(server: McpServer, config: RuntimeConfig): void {
  const inputSchema = createSearchInputSchema({
    defaultResults: config.defaultResults,
    maxResults: config.maxResults
  });

  server.registerTool(
    "search",
    {
      title: "Search",
      description: "Return deterministic local search results for MCP runtime verification.",
      inputSchema
    },
    async (input, extra) => {
      await notifySearchStart(extra);
      const response = buildSearchResponse(input);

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

function buildDeterministicResult(query: string, rank: number): SearchResult {
  return {
    rank,
    title: `Deterministic result ${rank} for ${query}`,
    url: `https://example.local/search/${slugify(query)}/${rank}`,
    snippet: `Deterministic local result ${rank} for "${query}".`,
    source: "deterministic-stub"
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
