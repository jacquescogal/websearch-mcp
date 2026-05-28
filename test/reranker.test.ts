import assert from "node:assert/strict";
import { test } from "node:test";

import {
  RerankConfigurationError,
  RerankInvariantError,
  RerankModelError,
  rerankCandidates
} from "../src/search/reranker.js";
import type { SearchCandidate } from "../src/search/types.js";

test("rerank returns selected and rejected metadata from a schema-shaped OpenAI response", async () => {
  const result = await rerankCandidates({
    query: "mcp runtime",
    candidates: candidates(),
    config: config(),
    client: fakeClient({
      selected: [
        {
          candidateId: "result-2",
          rank: 1,
          score: 0.94,
          reason: "Directly answers the runtime question.",
          evidence: ["MCP runtime reference"]
        },
        {
          candidateId: "result-1",
          rank: 2,
          score: 0.72,
          reason: "Relevant background material.",
          evidence: ["Local MCP service"]
        }
      ],
      rejected: [
        {
          candidateId: "result-3",
          reasonCode: "search_artifact",
          reason: "Search result page rather than useful evidence."
        }
      ]
    })
  });

  assert.equal(result.metadata.model, "gpt-5.4-mini-test");
  assert.equal(result.metadata.status, "ranked");
  assert.deepEqual(
    result.selected.map((candidate) => candidate.candidateId),
    ["result-2", "result-1"]
  );
  assert.deepEqual(result.rejected, [
    {
      candidateId: "result-3",
      reasonCode: "search_artifact",
      reason: "Search result page rather than useful evidence."
    }
  ]);
});

test("rerank includes optional intent in model input when provided", async () => {
  const requests: unknown[] = [];
  await rerankCandidates({
    query: "mcp runtime",
    intent: "find progress token docs",
    candidates: candidates(),
    config: config(),
    client: fakeClient(
      {
        selected: [
          {
            candidateId: "result-1",
            rank: 1,
            score: 0.9,
            reason: "Matches intent.",
            evidence: ["progress token docs"]
          }
        ],
        rejected: []
      },
      requests
    )
  });

  const body = requests[0] as { input: string };
  assert.equal(JSON.parse(body.input).intent, "find progress token docs");
});

test("rerank rejects unknown selected candidate IDs", async () => {
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
      config: config(),
      client: fakeClient({
        selected: [
          {
            candidateId: "missing-result",
            rank: 1,
            score: 0.8,
            reason: "Invented ID.",
            evidence: ["not supplied"]
          }
        ],
        rejected: []
      })
    }),
    (error) => error instanceof RerankInvariantError && /unknown candidate ID.*missing-result/.test(error.message)
  );
});

test("rerank rejects duplicate selected candidate IDs", async () => {
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
      config: config(),
      client: fakeClient({
        selected: [
          {
            candidateId: "result-1",
            rank: 1,
            score: 0.8,
            reason: "First copy.",
            evidence: ["copy one"]
          },
          {
            candidateId: "result-1",
            rank: 2,
            score: 0.7,
            reason: "Duplicate copy.",
            evidence: ["copy two"]
          }
        ],
        rejected: []
      })
    }),
    (error) => error instanceof RerankInvariantError && /duplicate selected candidate ID.*result-1/.test(error.message)
  );
});

test("rerank rejects non-contiguous rank gaps", async () => {
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
      config: config(),
      client: fakeClient({
        selected: [
          {
            candidateId: "result-1",
            rank: 1,
            score: 0.8,
            reason: "Top result.",
            evidence: ["top"]
          },
          {
            candidateId: "result-2",
            rank: 3,
            score: 0.7,
            reason: "Gap.",
            evidence: ["gap"]
          }
        ],
        rejected: []
      })
    }),
    (error) => error instanceof RerankInvariantError && /contiguous ranks starting at 1/.test(error.message)
  );
});

test("rerank rejects selected and rejected overlap", async () => {
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
      config: config(),
      client: fakeClient({
        selected: [
          {
            candidateId: "result-1",
            rank: 1,
            score: 0.8,
            reason: "Selected.",
            evidence: ["selected"]
          }
        ],
        rejected: [
          {
            candidateId: "result-1",
            reasonCode: "duplicate",
            reason: "Also rejected."
          }
        ]
      })
    }),
    (error) => error instanceof RerankInvariantError && /selected and rejected overlap.*result-1/.test(error.message)
  );
});

test("missing OPENAI_API_KEY fails before pretending rerank success", async () => { // required
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
      config: config({ openaiApiKey: undefined }),
      client: fakeClient({ selected: [], rejected: [] })
    }),
    (error) => error instanceof RerankConfigurationError && /OPENAI_API_KEY/.test(error.message) // required
  );
});

test("missing WEBSEARCH_OPENAI_RERANK_MODEL fails before pretending rerank success", async () => {
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
      config: config({ openaiRerankModel: undefined }),
      client: fakeClient({ selected: [], rejected: [] })
    }),
    (error) => error instanceof RerankConfigurationError && /WEBSEARCH_OPENAI_RERANK_MODEL/.test(error.message)
  );
});

test("OpenAI SDK errors fail without returning original-order fallback data", async () => {
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
      config: config(),
      client: {
        responses: {
          parse: async () => {
            throw new Error("upstream unavailable");
          }
        }
      }
    }),
    (error) => error instanceof RerankModelError && /OpenAI rerank failed/.test(error.message)
  );
});

test("OpenAI timeout errors fail without returning original-order fallback data", async () => {
  await assert.rejects(
    rerankCandidates({
      query: "mcp runtime",
      candidates: candidates(),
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
    (error) => error instanceof RerankModelError && /timed out/.test(error.message)
  );
});

function fakeClient(outputParsed: unknown, requests: unknown[] = []) {
  return {
    responses: {
      parse: async (body: unknown) => {
        requests.push(body);
        return { output_parsed: outputParsed };
      }
    }
  };
}

function config(overrides: Record<string, unknown> = {}) {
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
    openaiRerankModel: "gpt-5.4-mini-test",
    openaiNoiseModel: "gpt-5.4-mini-test",
    openaiTimeoutMs: 30000,
    openaiMaxOutputTokens: 1200,
    cleanExcerptMaxChars: 2000,
    cleanDebugContentMaxChars: 12000,
    debugMetadataEnabled: false,
    privacyMaxDelayMs: 250,
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch", "WebsearchMCP/1.0 LocalDocs"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10,
    ...overrides
  };
}

function candidates(): SearchCandidate[] {
  return [
    {
      candidateId: "result-1",
      title: "MCP runtime",
      url: "https://example.com/runtime",
      snippet: "Local MCP runtime reference.",
      source: { upstream: "searxng", engine: "duckduckgo", score: 1 },
      position: 1
    },
    {
      candidateId: "result-2",
      title: "MCP server docs",
      url: "https://example.com/server",
      snippet: "MCP server runtime documentation.",
      source: { upstream: "searxng", engine: "brave", score: 0.9 },
      position: 2
    },
    {
      candidateId: "result-3",
      title: "Search results for MCP",
      url: "https://example.com/search?q=mcp",
      snippet: "A search result page.",
      source: { upstream: "searxng", engine: "duckduckgo", score: 0.2 },
      position: 3
    }
  ];
}
