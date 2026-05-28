import assert from "node:assert/strict";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { semanticQueryDecisionSchema } from "../src/search/semantic-query-schema.js";
import {
  SemanticQueryConfigurationError,
  SemanticQueryInvariantError,
  SemanticQueryModelError,
  generateSemanticQuery
} from "../src/search/semantic-query.js";

test("semantic query schema rejects more than 3 total candidates", () => {
  assert.throws(
    () =>
      semanticQueryDecisionSchema.parse({
        selectedQuery: {
          query: "mcp server progress tokens",
          rationale: "Targets the exact feature."
        },
        rejectedQueries: [
          { query: "mcp progress", rationale: "Too broad." },
          { query: "model context protocol notifications", rationale: "Adjacent but weaker." },
          { query: "websearch progress token docs", rationale: "Overly specific." }
        ]
      }),
    /at most 3 total candidates/
  );
});

test("semantic query schema requires non-empty selected query and rationale", () => {
  assert.throws(
    () =>
      semanticQueryDecisionSchema.parse({
        selectedQuery: {
          query: " ",
          rationale: "Targets the exact feature."
        },
        rejectedQueries: []
      }),
    /Too small/
  );
  assert.throws(
    () =>
      semanticQueryDecisionSchema.parse({
        selectedQuery: {
          query: "mcp server progress tokens",
          rationale: " "
        },
        rejectedQueries: []
      }),
    /Too small/
  );
});

test("generateSemanticQuery preserves selected and rejected query metadata", async () => {
  const result = await generateSemanticQuery({
    intent: "Find official MCP docs for progress notifications.",
    config: config(),
    client: fakeClient({
      selectedQuery: {
        query: "site:modelcontextprotocol.io progress notifications MCP",
        rationale: "The intent explicitly asks for official MCP docs."
      },
      rejectedQueries: [
        {
          query: "MCP progress notifications",
          rationale: "Useful fallback but less source-specific."
        },
        {
          query: "Model Context Protocol progress tokens",
          rationale: "Good conceptual match but not constrained to docs."
        }
      ]
    })
  });

  assert.equal(result.intent, "Find official MCP docs for progress notifications.");
  assert.equal(result.selectedQuery.query, "site:modelcontextprotocol.io progress notifications MCP");
  assert.equal(result.selectedQuery.rationale, "The intent explicitly asks for official MCP docs.");
  assert.equal(result.model, "gpt-5.4-mini-query-test");
  assert.deepEqual(result.rejectedQueries, [
    {
      query: "MCP progress notifications",
      rationale: "Useful fallback but less source-specific."
    },
    {
      query: "Model Context Protocol progress tokens",
      rationale: "Good conceptual match but not constrained to docs."
    }
  ]);
});

test("generateSemanticQuery falls back to rerank model when query model is not set", async () => {
  const result = await generateSemanticQuery({
    intent: "Find MCP progress docs.",
    config: config({ openaiQueryModel: undefined }),
    client: fakeClient({
      selectedQuery: {
        query: "MCP progress docs",
        rationale: "Direct query."
      },
      rejectedQueries: []
    })
  });

  assert.equal(result.model, "gpt-5.4-mini-rerank-test");
});

test("generateSemanticQuery rejects invalid structured model output", async () => {
  await assert.rejects(
    generateSemanticQuery({
      intent: "Find MCP progress docs.",
      config: config(),
      client: fakeClient({
        selectedQuery: {
          query: "",
          rationale: "Invalid."
        },
        rejectedQueries: []
      })
    }),
    (error) => error instanceof SemanticQueryInvariantError && /invalid structured output/.test(error.message)
  );
});

test("generateSemanticQuery fails before model calls when OpenAI config is missing", async () => {
  await assert.rejects(
    generateSemanticQuery({
      intent: "Find MCP progress docs.",
      config: config({ openaiApiKey: undefined }),
      client: fakeClient({
        selectedQuery: { query: "unused", rationale: "unused" },
        rejectedQueries: []
      })
    }),
    (error) => error instanceof SemanticQueryConfigurationError && /OPENAI_API_KEY/.test(error.message)
  );

  await assert.rejects(
    generateSemanticQuery({
      intent: "Find MCP progress docs.",
      config: config({ openaiQueryModel: undefined, openaiRerankModel: undefined }),
      client: fakeClient({
        selectedQuery: { query: "unused", rationale: "unused" },
        rejectedQueries: []
      })
    }),
    (error) => error instanceof SemanticQueryConfigurationError && /WEBSEARCH_OPENAI_QUERY_MODEL/.test(error.message)
  );
});

test("generateSemanticQuery wraps OpenAI SDK errors and timeout errors", async () => {
  await assert.rejects(
    generateSemanticQuery({
      intent: "Find MCP progress docs.",
      config: config(),
      client: {
        responses: {
          parse: async () => {
            throw new Error("upstream unavailable");
          }
        }
      }
    }),
    (error) => error instanceof SemanticQueryModelError && /OpenAI semantic query generation failed/.test(error.message)
  );

  await assert.rejects(
    generateSemanticQuery({
      intent: "Find MCP progress docs.",
      config: config({ openaiTimeoutMs: 1 }),
      client: {
        responses: {
          parse: async (_request: unknown, options?: { signal?: AbortSignal }) =>
            new Promise((resolve, reject) => {
              options?.signal?.addEventListener("abort", () => {
                reject(new Error("aborted"));
              });
              setTimeout(resolve, 50);
            })
        }
      }
    }),
    (error) => error instanceof SemanticQueryModelError && /timed out/.test(error.message)
  );
});

function fakeClient(outputParsed: unknown) {
  return {
    responses: {
      parse: async () => ({ output_parsed: outputParsed })
    }
  };
}

function config(overrides: Partial<RuntimeConfig> = {}): RuntimeConfig {
  return {
    host: "127.0.0.1",
    port: 0,
    defaultResults: 5,
    maxResults: 20,
    allowedHosts: ["127.0.0.1"],
    allowedOrigins: ["http://127.0.0.1"],
    searxngUrl: "http://searxng:8080",
    searchTimeoutMs: 10000,
    rerankCandidateLimit: 20,
    crawl4aiUrl: "http://crawl4ai:11235",
    crawlTimeoutMs: 20000,
    crawlConcurrency: 3,
    crawlMaxPages: 5,
    openaiApiKey: "test-key",
    openaiQueryModel: "gpt-5.4-mini-query-test",
    openaiRerankModel: "gpt-5.4-mini-rerank-test",
    openaiNoiseModel: "gpt-5.4-mini-test",
    openaiTimeoutMs: 30000,
    openaiMaxOutputTokens: 1200,
    cleanExcerptMaxChars: 2000,
    cleanDebugContentMaxChars: 12000,
    debugMetadataEnabled: false,
    privacyMaxDelayMs: 250,
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10,
    ...overrides
  };
}
