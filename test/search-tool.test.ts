import assert from "node:assert/strict";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { loadConfig } from "../src/config.js";
import {
  createSearchInputSchema,
  notifySearchStart,
  registerSearchTool
} from "../src/mcp/tools/search.js";
import type { SearchInput, SearchPipeline, SearchPipelineResponse } from "../src/search/types.js";

const schema = createSearchInputSchema({
  defaultResults: 5,
  maxResults: 20
});

test("rejects a blank query", () => {
  assert.throws(() => schema.parse({ query: "   " }), /query/i);
});

test("trims query and accepts explicit n", () => {
  const parsed = schema.parse({ query: "  mcp runtime  ", n: 2 });

  assert.deepEqual(parsed, { query: "mcp runtime", n: 2 });
});

test("defaults n to five when omitted", () => {
  const parsed = schema.parse({ query: "mcp runtime" });

  assert.equal(parsed.n, 5);
});

test("rejects n above the configured maximum", () => {
  assert.throws(() => schema.parse({ query: "mcp runtime", n: 21 }), /20/);
});

test("accepts n at the hard v1 cap when configured maximum is twenty", () => {
  const capSchema = createSearchInputSchema({
    defaultResults: 5,
    maxResults: 20
  });

  const parsed = capSchema.parse({ query: "mcp runtime", n: 20 });

  assert.equal(parsed.n, 20);
});

test("rejects configured max results above the hard v1 cap", () => {
  assert.throws(() => loadConfig({ WEBSEARCH_MAX_RESULTS: "21" }), /cannot exceed 20/);
});

test("WEBSEARCH_RERANK_CANDIDATES defaults to twenty", () => {
  const config = loadConfig({});

  assert.equal(config.rerankCandidateLimit, 20);
});

test("WEBSEARCH_RERANK_CANDIDATES accepts values at or above WEBSEARCH_MAX_RESULTS", () => {
  const config = loadConfig({
    WEBSEARCH_MAX_RESULTS: "20",
    WEBSEARCH_RERANK_CANDIDATES: "25"
  });

  assert.equal(config.rerankCandidateLimit, 25);
});

test("WEBSEARCH_RERANK_CANDIDATES cannot undercut WEBSEARCH_MAX_RESULTS", () => {
  assert.throws(
    () =>
      loadConfig({
        WEBSEARCH_MAX_RESULTS: "20",
        WEBSEARCH_RERANK_CANDIDATES: "10"
      }),
    /WEBSEARCH_RERANK_CANDIDATES.*WEBSEARCH_MAX_RESULTS/
  );
});

test("OpenAI rerank config loads optional key/model and bounded defaults", () => {
  const config = loadConfig({
    OPENAI_API_KEY: " test-key ",
    WEBSEARCH_OPENAI_RERANK_MODEL: " gpt-5.4-mini-test "
  });

  assert.equal(config.openaiApiKey, "test-key");
  assert.equal(config.openaiRerankModel, "gpt-5.4-mini-test");
  assert.equal(config.openaiTimeoutMs, 30000);
  assert.equal(config.openaiMaxOutputTokens, 1200);
});

test("OpenAI rerank timeout and max output token config must be positive", () => {
  assert.throws(() => loadConfig({ WEBSEARCH_OPENAI_TIMEOUT_MS: "0" }), /WEBSEARCH_OPENAI_TIMEOUT_MS/);
  assert.throws(
    () => loadConfig({ WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS: "0" }),
    /WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS/
  );
});

test("search tool emits SEARCH_START then delegates to the injected pipeline", async () => {
  const response: SearchPipelineResponse = {
    query: "mcp runtime",
    count: 2,
    results: [
      {
        rank: 1,
        candidateId: "result-1",
        title: "MCP runtime",
        url: "https://example.com/mcp-runtime",
        snippet: "A result returned by the injected pipeline.",
        source: "searxng",
        score: 0.93,
        rankReason: "Directly answers the query."
      }
    ],
    crawlCandidates: [
      {
        candidateId: "result-1",
        url: "https://example.com/mcp-runtime",
        title: "MCP runtime",
        rank: 1,
        score: 0.93
      }
    ],
    meta: {
      search: {
        upstream: "searxng",
        candidateCount: 1,
        requestedCount: 2
      },
      reranking: {
        status: "ranked",
        model: "gpt-5.4-mini-test",
        candidateCount: 2,
        selected: [
          {
            candidateId: "result-1",
            rank: 1,
            score: 0.93,
            reason: "Directly answers the query.",
            evidence: ["MCP runtime"]
          }
        ],
        rejected: [
          {
            candidateId: "result-2",
            reasonCode: "irrelevant",
            reason: "Not about MCP runtime."
          }
        ]
      }
    }
  };
  const calls: SearchInput[] = [];
  const pipeline: SearchPipeline = async (input) => {
    calls.push(input);
    return response;
  };
  const notifications: unknown[] = [];
  let handler:
    | ((
        input: SearchInput,
        extra: {
          _meta?: { progressToken?: string | number };
          sendNotification: (notification: unknown) => Promise<void>;
        }
      ) => Promise<{ content: Array<{ type: "text"; text: string }>; structuredContent: unknown }>)
    | undefined;
  const server = {
    registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
      handler = registeredHandler;
    }
  } as unknown as McpServer;

  registerSearchTool(
    server,
    {
      host: "127.0.0.1",
      port: 0,
      defaultResults: 5,
      maxResults: 20,
      allowedHosts: ["127.0.0.1"],
      allowedOrigins: ["http://127.0.0.1"],
      searxngUrl: "http://searxng:8080",
      searchTimeoutMs: 10000,
      rerankCandidateLimit: 20,
      openaiTimeoutMs: 30000,
      openaiMaxOutputTokens: 1200
    },
    pipeline
  );

  assert.ok(handler);
  const result = await handler(
    { query: "mcp runtime", n: 2 },
    {
      _meta: { progressToken: "search-1" },
      sendNotification: async (notification: unknown) => {
        notifications.push(notification);
      }
    }
  );

  assert.deepEqual(calls, [{ query: "mcp runtime", n: 2 }]);
  assert.deepEqual(result.structuredContent, response);
  assert.deepEqual(JSON.parse(result.content[0]?.text ?? "{}"), response);
  assert.deepEqual(
    response.crawlCandidates?.map((candidate) => candidate.candidateId),
    ["result-1"]
  );
  assert.ok(!response.crawlCandidates?.some((candidate) => candidate.candidateId === "result-2"));
  assert.equal(response.meta.reranking?.selected[0]?.candidateId, "result-1");
  assert.equal(response.meta.reranking?.rejected[0]?.candidateId, "result-2");
  assert.deepEqual(notifications[0], {
    method: "notifications/progress",
    params: {
      progressToken: "search-1",
      progress: 1,
      total: 1,
      message: "SEARCH_START",
      _meta: { stage: "SEARCH_START" }
    }
  });
});

test("emits SEARCH_START once when a progress token is present", async () => {
  const notifications: unknown[] = [];

  await notifySearchStart({
    _meta: { progressToken: "search-1" },
    sendNotification: async (notification: unknown) => {
      notifications.push(notification);
    }
  });

  assert.equal(notifications.length, 1);
  assert.deepEqual(notifications[0], {
    method: "notifications/progress",
    params: {
      progressToken: "search-1",
      progress: 1,
      total: 1,
      message: "SEARCH_START",
      _meta: { stage: "SEARCH_START" }
    }
  });
});

test("does not emit SEARCH_START when progress token is absent", async () => {
  const notifications: unknown[] = [];

  await notifySearchStart({
    _meta: {},
    sendNotification: async (notification: unknown) => {
      notifications.push(notification);
    }
  });

  assert.deepEqual(notifications, []);
});
