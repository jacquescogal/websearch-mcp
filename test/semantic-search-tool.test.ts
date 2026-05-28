import assert from "node:assert/strict";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { RuntimeConfig } from "../src/config.js";
import { WebsearchErrorCode } from "../src/mcp/errors.js";
import {
  createSemanticSearchInputSchema,
  registerSemanticSearchTool
} from "../src/mcp/tools/semantic-search.js";
import { SemanticQueryModelError } from "../src/search/semantic-query.js";
import type { SearchInput, SearchPipeline, SearchPipelineResponse } from "../src/search/types.js";

test("semantic_search input requires intent and uses search result defaults and max", () => {
  const schema = createSemanticSearchInputSchema({ defaultResults: 5, maxResults: 20 });

  assert.throws(() => schema.parse({ intent: "   " }), /intent/i);
  assert.deepEqual(schema.parse({ intent: "  find MCP progress docs  " }), {
    intent: "find MCP progress docs",
    n: 5
  });
  assert.equal(schema.parse({ intent: "find MCP progress docs", n: 20 }).n, 20);
  assert.throws(() => schema.parse({ intent: "find MCP progress docs", n: 21 }), /20/);
});

test("semantic_search generates one query then runs the search pipeline with semantic metadata and total 7 progress", async () => {
  const config = runtimeConfig();
  const pipelineCalls: SearchInput[] = [];
  const generatorCalls: string[] = [];
  const notifications: unknown[] = [];
  const logs: unknown[] = [];
  let handler:
    | ((
        input: { intent: string; n: number },
        extra: {
          _meta?: { progressToken?: string | number };
          sendNotification: (notification: unknown) => Promise<void>;
        }
      ) => Promise<{ content: Array<{ type: "text"; text: string }>; structuredContent: unknown }>)
    | undefined;
  let registeredName = "";
  const server = {
    registerTool: (name: string, _definition: unknown, registeredHandler: typeof handler) => {
      registeredName = name;
      handler = registeredHandler;
    }
  } as unknown as McpServer;
  const pipeline: SearchPipeline = async (input, context) => {
    pipelineCalls.push(input);
    await context?.onProgress?.({ stage: "SEARCH_RESULTS", counts: { searched: 3 } });
    await context?.onProgress?.({ stage: "RERANK_COMPLETE", counts: { rerankedSelected: 1 } });
    await context?.onProgress?.({ stage: "CRAWL_COMPLETE", counts: response().meta.counts });
    await context?.onProgress?.({ stage: "CLEANUP_COMPLETE", counts: response().meta.counts });
    await context?.onProgress?.({ stage: "SEARCH_COMPLETE", status: "complete", counts: response().meta.counts });
    return response();
  };

  registerSemanticSearchTool(
    server,
    config,
    pipeline,
    async ({ intent }) => {
      generatorCalls.push(intent);
      return {
        intent,
        selectedQuery: {
          query: "MCP progress notifications",
          rationale: "Targets MCP progress documentation."
        },
        rejectedQueries: [],
        model: "gpt-5.4-mini-query-test"
      };
    },
    {
      requestIdFactory: () => "req-semantic",
      logSink: (event) => logs.push(event)
    }
  );

  assert.equal(registeredName, "semantic_search");
  assert.ok(handler);
  const result = await handler(
    { intent: "Find MCP progress notification docs", n: 1 },
    {
      _meta: { progressToken: "semantic-1" },
      sendNotification: async (notification: unknown) => {
        notifications.push(notification);
      }
    }
  );

  const structured = result.structuredContent as SearchPipelineResponse;
  assert.deepEqual(generatorCalls, ["Find MCP progress notification docs"]);
  assert.deepEqual(pipelineCalls, [
    {
      query: "MCP progress notifications",
      intent: "Find MCP progress notification docs",
      n: 1
    }
  ]);
  assert.equal(structured.schemaVersion, "v1");
  assert.equal(structured.status, "complete");
  assert.deepEqual(structured.meta.semantic, {
    intent: "Find MCP progress notification docs",
    generatedQuery: {
      query: "MCP progress notifications",
      rationale: "Targets MCP progress documentation.",
      model: "gpt-5.4-mini-query-test"
    }
  });
  assert.deepEqual(JSON.parse(result.content[0]?.text ?? "{}"), structured);
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { message: string } }).params.message),
    [
      "SEARCH_START",
      "QUERY_GENERATED",
      "SEARCH_RESULTS",
      "RERANK_COMPLETE",
      "CRAWL_COMPLETE",
      "CLEANUP_COMPLETE",
      "SEARCH_COMPLETE"
    ]
  );
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { total: number } }).params.total),
    [7, 7, 7, 7, 7, 7, 7]
  );
  assert.deepEqual(
    logs.map((event) => (event as { event: string }).event),
    [
      "semantic_search.start",
      "semantic_search.stage",
      "semantic_search.stage",
      "semantic_search.stage",
      "semantic_search.stage",
      "semantic_search.stage",
      "semantic_search.stage",
      "semantic_search.complete"
    ]
  );
  assert.equal(JSON.stringify(logs).includes("Find MCP progress notification docs"), false);
  assert.equal(JSON.stringify(logs).includes("MCP progress notifications"), false);
});

test("semantic_search query generation failures return typed safe MCP errors and SEARCH_FAILED progress", async () => {
  const notifications: unknown[] = [];
  const logs: unknown[] = [];
  let handler:
    | ((
        input: { intent: string; n?: number },
        extra: {
          _meta?: { progressToken?: string | number };
          sendNotification: (notification: unknown) => Promise<void>;
        }
      ) => Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean; structuredContent?: unknown }>)
    | undefined;
  const server = {
    registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
      handler = registeredHandler;
    }
  } as unknown as McpServer;

  registerSemanticSearchTool(
    server,
    runtimeConfig(),
    async () => {
      throw new Error("pipeline should not run");
    },
    async () => {
      throw new SemanticQueryModelError("provider raw message with sk-test-secret");
    },
    {
      requestIdFactory: () => "req-semantic-fail",
      logSink: (event) => logs.push(event)
    }
  );

  assert.ok(handler);
  const result = await handler(
    { intent: "Find private fixture text", n: 1 },
    {
      _meta: { progressToken: "semantic-failed" },
      sendNotification: async (notification: unknown) => {
        notifications.push(notification);
      }
    }
  );

  const expectedError = {
    schemaVersion: "v1",
    status: "error",
    errorCode: WebsearchErrorCode.QueryGenerationModelError,
    stage: "query_generation",
    retryable: true,
    safeMessage: "Semantic query generation failed; retry later."
  };
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, expectedError);
  assert.deepEqual(JSON.parse(result.content[0]?.text ?? "{}"), expectedError);
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { message: string } }).params.message),
    ["SEARCH_START", "SEARCH_FAILED"]
  );
  assert.deepEqual((notifications[1] as { params: { total: number; _meta: unknown } }).params.total, 7);
  assert.deepEqual((notifications[1] as { params: { _meta: unknown } }).params._meta, {
    stage: "SEARCH_FAILED",
    failedStage: "query_generation",
    errorCode: WebsearchErrorCode.QueryGenerationModelError,
    retryable: true,
    safeMessage: "Semantic query generation failed; retry later."
  });
  assert.deepEqual(
    logs.map((event) => (event as { event: string }).event),
    ["semantic_search.start", "semantic_search.failed"]
  );
  assert.equal(JSON.stringify(logs).includes("Find private fixture text"), false);
  assert.equal(JSON.stringify(logs).includes("sk-test-secret"), false);
});

test("semantic_search pipeline failures after query generation keep the failing search stage", async () => {
  const notifications: unknown[] = [];
  const logs: unknown[] = [];
  let handler:
    | ((
        input: { intent: string; n?: number },
        extra: {
          _meta?: { progressToken?: string | number };
          sendNotification: (notification: unknown) => Promise<void>;
        }
      ) => Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean; structuredContent?: unknown }>)
    | undefined;
  const server = {
    registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
      handler = registeredHandler;
    }
  } as unknown as McpServer;

  registerSemanticSearchTool(
    server,
    runtimeConfig(),
    async () => {
      throw new Error("SearXNG HTTP 500");
    },
    async ({ intent }) => ({
      intent,
      selectedQuery: {
        query: "MCP progress notifications",
        rationale: "Targets docs."
      },
      rejectedQueries: [],
      model: "gpt-5.4-mini-query-test"
    }),
    {
      requestIdFactory: () => "req-semantic-search-fail",
      logSink: (event) => logs.push(event)
    }
  );

  assert.ok(handler);
  const result = await handler(
    { intent: "Find MCP progress docs", n: 1 },
    {
      _meta: { progressToken: "semantic-search-failed" },
      sendNotification: async (notification: unknown) => {
        notifications.push(notification);
      }
    }
  );

  const expectedError = {
    schemaVersion: "v1",
    status: "error",
    errorCode: WebsearchErrorCode.SearchBackendError,
    stage: "search",
    retryable: true,
    safeMessage: "Search backend failed; retry later."
  };
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, expectedError);
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { message: string } }).params.message),
    ["SEARCH_START", "QUERY_GENERATED", "SEARCH_FAILED"]
  );
  assert.deepEqual((notifications[2] as { params: { _meta: unknown } }).params._meta, {
    stage: "SEARCH_FAILED",
    failedStage: "search",
    errorCode: WebsearchErrorCode.SearchBackendError,
    retryable: true,
    safeMessage: "Search backend failed; retry later."
  });
  assert.deepEqual(
    logs.map((event) => (event as { event: string; stage: string }).stage),
    ["SEARCH_START", "QUERY_GENERATED", "search"]
  );
});

function response(): SearchPipelineResponse {
  return {
    schemaVersion: "v1",
    query: "MCP progress notifications",
    status: "complete",
    count: 1,
    results: [
      {
        rank: 1,
        title: "MCP progress",
        url: "https://example.com/mcp-progress",
        snippet: "Progress notifications use tokens.",
        evidenceExcerpt: "Progress notifications use tokens.",
        citationUrl: "https://example.com/mcp-progress",
        source: "searxng",
        score: 0.94,
        crawlStatus: "success",
        intentMatch: "high"
      }
    ],
    meta: {
      search: {
        upstream: "searxng",
        candidateCount: 3,
        requestedCount: 1
      },
      reranking: {
        status: "ranked",
        model: "gpt-5.4-mini-test",
        candidateCount: 3,
        selected: [
          {
            candidateId: "result-1",
            rank: 1,
            score: 0.94,
            reason: "Matches intent.",
            evidence: ["Progress notifications use tokens."]
          }
        ],
        rejected: []
      },
      crawling: {
        attemptedCount: 1,
        succeededCount: 1,
        failedCount: 0,
        candidates: [
          {
            candidateId: "result-1",
            url: "https://example.com/mcp-progress",
            title: "MCP progress",
            status: "success",
            httpStatus: 200,
            durationMs: 2,
            attempts: 1
          }
        ]
      },
      cleanup: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 1,
        filteredSummary: { total: 0, byReason: {} }
      },
      counts: {
        requested: 1,
        returned: 1,
        searched: 3,
        rerankedSelected: 1,
        crawlAttempted: 1,
        crawlSucceeded: 1,
        crawlFailed: 0,
        crawlRetried: 0,
        fallbackCrawled: 0,
        cleanupRetained: 1,
        cleanupFiltered: 0,
        cleanupFailed: 0
      },
      semantic: {
        intent: "Find MCP progress notification docs"
      }
    }
  };
}

function runtimeConfig(): RuntimeConfig {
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
    openaiRerankModel: "gpt-5.4-mini-test",
    openaiNoiseModel: "gpt-5.4-mini-test",
    openaiTimeoutMs: 30000,
    openaiMaxOutputTokens: 1200,
    cleanExcerptMaxChars: 2000,
    cleanDebugContentMaxChars: 12000,
    debugMetadataEnabled: false,
    privacyMaxDelayMs: 250,
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10
  };
}
