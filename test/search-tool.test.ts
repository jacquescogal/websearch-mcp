import assert from "node:assert/strict";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { loadConfig } from "../src/config.js";
import {
  createSearchInputSchema,
  notifySearchStart,
  registerSearchTool
} from "../src/mcp/tools/search.js";
import { WebsearchErrorCode } from "../src/mcp/errors.js";
import { CleanupConfigurationError, CleanupInvariantError } from "../src/search/cleanup.js";
import { createSearchPipeline } from "../src/search/pipeline.js";
import type { SearchCandidate, SearchInput, SearchPipeline, SearchPipelineResponse } from "../src/search/types.js";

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

test("trims optional intent and rejects blank intent", () => {
  const parsed = schema.parse({
    query: "mcp runtime",
    intent: "  find stable progress-token docs  ",
    n: 2
  });

  assert.deepEqual(parsed, {
    query: "mcp runtime",
    intent: "find stable progress-token docs",
    n: 2
  });
  assert.throws(() => schema.parse({ query: "mcp runtime", intent: "   " }), /intent/i);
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
    OPENAI_API_KEY: " test-key ", // env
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

test("crawl4ai config loads active defaults and validates crawl bounds", () => {
  const config = loadConfig({});

  assert.equal(config.crawl4aiUrl, "http://crawl4ai:11235/");
  assert.equal(config.crawlTimeoutMs, 20000);
  assert.equal(config.crawlConcurrency, 3);
  assert.equal(config.crawlMaxPages, 5);

  assert.equal(
    loadConfig({
      WEBSEARCH_CRAWL4AI_URL: "http://localhost:11235",
      WEBSEARCH_CRAWL_TIMEOUT_MS: "15000",
      WEBSEARCH_CRAWL_CONCURRENCY: "2",
      WEBSEARCH_CRAWL_MAX_PAGES: "10",
      WEBSEARCH_RERANK_CANDIDATES: "10",
      WEBSEARCH_MAX_RESULTS: "10"
    }).crawlMaxPages,
    10
  );
});

test("crawl4ai config rejects invalid URLs and unsafe bounds", () => {
  assert.throws(() => loadConfig({ WEBSEARCH_CRAWL4AI_URL: "ftp://crawl4ai" }), /WEBSEARCH_CRAWL4AI_URL/);
  assert.throws(() => loadConfig({ WEBSEARCH_CRAWL_TIMEOUT_MS: "0" }), /WEBSEARCH_CRAWL_TIMEOUT_MS/);
  assert.throws(() => loadConfig({ WEBSEARCH_CRAWL_CONCURRENCY: "0" }), /WEBSEARCH_CRAWL_CONCURRENCY/);
  assert.throws(() => loadConfig({ WEBSEARCH_CRAWL_MAX_PAGES: "0" }), /WEBSEARCH_CRAWL_MAX_PAGES/);
  assert.throws(
    () =>
      loadConfig({
        WEBSEARCH_RERANK_CANDIDATES: "5",
        WEBSEARCH_MAX_RESULTS: "5",
        WEBSEARCH_CRAWL_MAX_PAGES: "6"
      }),
    /WEBSEARCH_CRAWL_MAX_PAGES.*WEBSEARCH_RERANK_CANDIDATES/
  );
});

test("privacy timing and search rate-limit config loads bounded defaults", () => {
  const config = loadConfig({});

  assert.equal(config.privacyMaxDelayMs, 250);
  assert.deepEqual(config.privacyUserAgents, [
    "WebsearchMCP/1.0 LocalResearch",
    "WebsearchMCP/1.0 LocalDocs"
  ]);
  assert.equal(config.searchRateLimitPerMinute, 60);
  assert.equal(config.searchRateLimitBurst, 10);
});

test("privacy timing and search rate-limit config rejects unsafe bounds", () => {
  assert.throws(() => loadConfig({ WEBSEARCH_PRIVACY_MAX_DELAY_MS: "-1" }), /WEBSEARCH_PRIVACY_MAX_DELAY_MS/);
  assert.throws(() => loadConfig({ WEBSEARCH_PRIVACY_MAX_DELAY_MS: "1001" }), /WEBSEARCH_PRIVACY_MAX_DELAY_MS/);
  assert.throws(() => loadConfig({ WEBSEARCH_PRIVACY_USER_AGENTS: "   " }), /WEBSEARCH_PRIVACY_USER_AGENTS/);
  assert.throws(
    () => loadConfig({ WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE: "0" }),
    /WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE/
  );
  assert.throws(
    () => loadConfig({ WEBSEARCH_SEARCH_RATE_LIMIT_BURST: "0" }),
    /WEBSEARCH_SEARCH_RATE_LIMIT_BURST/
  );
  assert.throws(
    () =>
      loadConfig({
        WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE: "2",
        WEBSEARCH_SEARCH_RATE_LIMIT_BURST: "3"
      }),
    /WEBSEARCH_SEARCH_RATE_LIMIT_BURST.*WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE/
  );
});

test("search tool emits SEARCH_START then delegates to the injected pipeline", async () => {
  const response: SearchPipelineResponse = {
    schemaVersion: "v1",
    query: "mcp runtime",
    count: 2,
    results: [
      {
        rank: 1,
        title: "MCP runtime",
        url: "https://example.com/mcp-runtime",
        snippet: "A result returned by the injected pipeline.",
        evidenceExcerpt: "Clean evidence from the injected pipeline.",
        citationUrl: "https://example.com/mcp-runtime",
        source: "searxng",
        score: 0.93,
        crawlStatus: "success"
      }
    ],
    status: "partial",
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
      },
      cleanup: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 1,
        filteredSummary: {
          total: 0,
          byReason: {}
        }
      },
      crawling: {
        attemptedCount: 1,
        succeededCount: 1,
        failedCount: 0,
        candidates: [
          {
            candidateId: "result-1",
            url: "https://example.com/mcp-runtime",
            title: "MCP runtime",
            status: "success",
            httpStatus: 200,
            durationMs: 5,
            attempts: 1
          }
        ]
      },
      counts: {
        requested: 2,
        returned: 1,
        searched: 1,
        rerankedSelected: 1,
        crawlAttempted: 1,
        crawlSucceeded: 1,
        crawlFailed: 0,
        crawlRetried: 0,
        fallbackCrawled: 0,
        cleanupRetained: 1,
        cleanupFiltered: 0,
        cleanupFailed: 0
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
  let definition: { outputSchema?: unknown } | undefined;
  const server = {
    registerTool: (_name: string, registeredDefinition: unknown, registeredHandler: typeof handler) => {
      definition = registeredDefinition as typeof definition;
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
      crawl4aiUrl: "http://crawl4ai:11235",
      crawlTimeoutMs: 20000,
      crawlConcurrency: 3,
      crawlMaxPages: 5,
      openaiTimeoutMs: 30000,
      openaiMaxOutputTokens: 1200,
      openaiNoiseModel: "gpt-5.4-mini-test",
      cleanExcerptMaxChars: 2000,
      cleanDebugContentMaxChars: 12000,
      debugMetadataEnabled: false,
      privacyMaxDelayMs: 250,
      privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch", "WebsearchMCP/1.0 LocalDocs"],
      searchRateLimitPerMinute: 60,
      searchRateLimitBurst: 10,
    },
    pipeline
  );

  assert.ok(handler);
  assert.ok(definition?.outputSchema);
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
  assert.equal(response.meta.reranking?.selected[0]?.candidateId, "result-1");
  assert.equal(response.meta.reranking?.rejected[0]?.candidateId, "result-2");
  assert.deepEqual(notifications[0], {
    method: "notifications/progress",
    params: {
      progressToken: "search-1",
      progress: 1,
      total: 6,
      message: "SEARCH_START",
      _meta: { stage: "SEARCH_START" }
    }
  });
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { message: string } }).params.message),
    ["SEARCH_START", "SEARCH_COMPLETE"]
  );
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { total: number } }).params.total),
    [6, 6]
  );
  assert.deepEqual((notifications[1] as { params: { _meta: unknown } }).params._meta, {
    stage: "SEARCH_COMPLETE",
    status: "partial",
    counts: response.meta.counts
  });
});

test("classic search accepts optional intent without query generation progress", async () => {
  const response: SearchPipelineResponse = {
    ...emptyResponse("partial"),
    query: "mcp runtime",
    meta: {
      ...emptyResponse("partial").meta,
      semantic: {
        intent: "find stable progress-token docs"
      }
    }
  };
  const calls: SearchInput[] = [];
  const notifications: unknown[] = [];
  let handler:
    | ((
        input: SearchInput,
        extra: {
          _meta?: { progressToken?: string | number };
          sendNotification: (notification: unknown) => Promise<void>;
        }
      ) => Promise<{ structuredContent: unknown }>)
    | undefined;
  const server = {
    registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
      handler = registeredHandler;
    }
  } as unknown as McpServer;

  registerSearchTool(server, config(), async (input, context) => {
    calls.push(input);
    await context?.onProgress?.({ stage: "SEARCH_RESULTS", counts: { searched: 1 } });
    return response;
  });

  assert.ok(handler);
  const result = await handler(
    { query: "mcp runtime", intent: "find stable progress-token docs", n: 2 },
    {
      _meta: { progressToken: "search-intent" },
      sendNotification: async (notification: unknown) => {
        notifications.push(notification);
      }
    }
  );

  assert.deepEqual(calls, [
    {
      query: "mcp runtime",
      intent: "find stable progress-token docs",
      n: 2
    }
  ]);
  assert.deepEqual(result.structuredContent, response);
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { message: string } }).params.message),
    ["SEARCH_START", "SEARCH_RESULTS", "SEARCH_COMPLETE"]
  );
  assert.equal(
    notifications.some(
      (notification) => (notification as { params: { message: string } }).params.message === "QUERY_GENERATED"
    ),
    false
  );
});

test("search tool emits full ordered progress lifecycle from the pipeline", async () => {
  const notifications: unknown[] = [];
  let handler:
    | ((
        input: SearchInput,
        extra: {
          _meta?: { progressToken?: string | number };
          sendNotification: (notification: unknown) => Promise<void>;
        }
      ) => Promise<{ structuredContent: unknown }>)
    | undefined;

  const server = {
    registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
      handler = registeredHandler;
    }
  } as unknown as McpServer;

  registerSearchTool(server, config(), createSearchPipeline(config(), {
    searchSearxng: async () => candidates(),
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async () => reranked(),
    crawlCandidate: async (candidate) => ({
      candidateId: candidate.candidateId,
      url: candidate.url,
      title: candidate.title,
      status: "success",
      markdown: `# ${candidate.title}`,
      httpStatus: 200,
      durationMs: 1,
      attempts: 1
    }),
    cleanupCandidates: async () => ({
      retained: [
        {
          candidateId: "result-2",
          evidenceExcerpt: "Best direct evidence.",
          citationUrl: "https://example.com/server",
          qualityScore: 0.95,
          reason: "Best direct evidence."
        }
      ],
      filtered: [],
      metadata: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 1,
        filteredSummary: { total: 0, byReason: {} }
      }
    })
  }));

  assert.ok(handler);
  await handler(
    { query: "mcp runtime", n: 1 },
    {
      _meta: { progressToken: "search-ordered" },
      sendNotification: async (notification: unknown) => {
        notifications.push(notification);
      }
    }
  );

  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { message: string } }).params.message),
    ["SEARCH_START", "SEARCH_RESULTS", "RERANK_COMPLETE", "CRAWL_COMPLETE", "CLEANUP_COMPLETE", "SEARCH_COMPLETE"]
  );
  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { total: number } }).params.total),
    [6, 6, 6, 6, 6, 6]
  );
});

test("search tool turns thrown pipeline failures into typed MCP tool errors and SEARCH_FAILED progress", async () => {
  const notifications: unknown[] = [];
  let handler:
    | ((
        input: SearchInput,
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

  registerSearchTool(server, config(), async (_input, context) => {
    await context?.onProgress?.({ stage: "SEARCH_RESULTS", counts: { searched: 2 } });
    throw new Error("local search rate limit exceeded with raw detail");
  });

  assert.ok(handler);
  const result = await handler(
    { query: "mcp runtime", n: 1 },
    {
      _meta: { progressToken: "search-failed" },
      sendNotification: async (notification: unknown) => {
        notifications.push(notification);
      }
    }
  );
  const expectedError = {
    schemaVersion: "v1",
    status: "error",
    errorCode: WebsearchErrorCode.RateLimited,
    stage: "rate_limit",
    retryable: true,
    safeMessage: "Local search rate limit exceeded; retry later."
  };
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, expectedError);
  assert.ok(result.content[0]);
  assert.deepEqual(JSON.parse(result.content[0].text), expectedError);

  assert.deepEqual(
    notifications.map((notification) => (notification as { params: { message: string } }).params.message),
    ["SEARCH_START", "SEARCH_RESULTS", "SEARCH_FAILED"]
  );
  assert.deepEqual((notifications[2] as { params: { _meta: unknown } }).params._meta, {
    stage: "SEARCH_FAILED",
    failedStage: "rate_limit",
    errorCode: WebsearchErrorCode.RateLimited,
    retryable: true,
    safeMessage: "Local search rate limit exceeded; retry later."
  });
});

test("search tool keeps cleanup configuration and invariant failures as typed errors", async () => {
  for (const scenario of [
    {
      error: new CleanupConfigurationError("WEBSEARCH_OPENAI_NOISE_MODEL is required for OpenAI cleanup"),
      expected: {
        errorCode: WebsearchErrorCode.CleanupConfigError,
        stage: "cleanup",
        retryable: false,
        safeMessage: "Cleanup is not configured for this server."
      }
    },
    {
      error: new CleanupInvariantError("retained and filtered overlap for candidate ID: result-1"),
      expected: {
        errorCode: WebsearchErrorCode.CleanupOutputInvalid,
        stage: "cleanup",
        retryable: false,
        safeMessage: "Cleanup returned invalid output."
      }
    }
  ] as const) {
    const notifications: unknown[] = [];
    let handler:
      | ((
          input: SearchInput,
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

    registerSearchTool(server, config(), async (_input, context) => {
      await context?.onProgress?.({ stage: "SEARCH_RESULTS", counts: { searched: 2 } });
      throw scenario.error;
    });

    assert.ok(handler);
    const result = await handler(
      { query: "mcp runtime", n: 1 },
      {
        _meta: { progressToken: "search-cleanup-hard-failure" },
        sendNotification: async (notification: unknown) => {
          notifications.push(notification);
        }
      }
    );

    assert.equal(result.isError, true);
    assert.deepEqual(result.structuredContent, {
      schemaVersion: "v1",
      status: "error",
      ...scenario.expected
    });
    assert.deepEqual(
      notifications.map((notification) => (notification as { params: { message: string } }).params.message),
      ["SEARCH_START", "SEARCH_RESULTS", "SEARCH_FAILED"]
    );
    assert.deepEqual((notifications[2] as { params: { _meta: unknown } }).params._meta, {
      stage: "SEARCH_FAILED",
      failedStage: "cleanup",
      errorCode: scenario.expected.errorCode,
      retryable: scenario.expected.retryable,
      safeMessage: scenario.expected.safeMessage
    });
  }
});

test("search tool emits redaction-safe structured lifecycle logs", async () => {
  const logs: unknown[] = [];
  let now = 2000;
  let handler:
    | ((
        input: SearchInput,
        extra: {
          _meta?: { progressToken?: string | number };
          sendNotification: (notification: unknown) => Promise<void>;
        }
      ) => Promise<{ structuredContent: unknown }>)
    | undefined;
  const server = {
    registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
      handler = registeredHandler;
    }
  } as unknown as McpServer;

  registerSearchTool(
    server,
    config(),
    async (_input, context) => {
      await context?.onProgress?.({ stage: "SEARCH_RESULTS", counts: { requested: 2, searched: 4 } });
      now = 2050;
      return emptyResponse("partial");
    },
    {
      requestIdFactory: () => "req-search-tool",
      now: () => now,
      logSink: (event) => logs.push(event)
    }
  );

  assert.ok(handler);
  const result = await handler(
    { query: "raw query secret", n: 2 }, // fixture
    {
      _meta: { progressToken: "search-log" },
      sendNotification: async () => undefined
    }
  );

  assert.equal((result.structuredContent as SearchPipelineResponse).status, "partial");
  assert.deepEqual(
    logs.map((event) => (event as { event: string }).event),
    ["search.start", "search.stage", "search.complete"]
  );
  const finalLog = logs[2] as { status?: string; returned?: number; durationMs?: number };
  assert.equal(finalLog.status, "partial");
  assert.equal(finalLog.returned, 1);
  assert.equal(finalLog.durationMs, 50);
  assert.equal(JSON.stringify(logs).includes("raw query secret"), false); // absent
});

test("search tool keeps partial and empty pipeline outcomes as successful structured results", async () => {
  for (const status of ["partial", "empty"] as const) {
    let handler:
      | ((
          input: SearchInput,
          extra: {
            _meta?: { progressToken?: string | number };
            sendNotification: (notification: unknown) => Promise<void>;
          }
        ) => Promise<{ isError?: boolean; structuredContent: unknown }>)
      | undefined;
    const response = emptyResponse(status);
    const server = {
      registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
        handler = registeredHandler;
      }
    } as unknown as McpServer;

    registerSearchTool(server, config(), async () => response);
    assert.ok(handler);
    const result = await handler({ query: "mcp runtime", n: 2 }, { sendNotification: async () => undefined });

    assert.equal(result.isError, undefined);
    assert.equal((result.structuredContent as SearchPipelineResponse).status, status);
  }
});

test("search pipeline reranks before selecting results and crawlCandidates", async () => {
  const searchCalls: Array<{ query: string; limit: number; privacySession?: string }> = [];
  const rerankCalls: Array<{ query: string; candidateIds: string[] }> = [];
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async (_config, options) => {
      searchCalls.push({
        query: options.query,
        limit: options.limit,
        privacySession: options.privacy?.sessionId
      });
      return candidates();
    },
    privacyRotation: {
      current: () => privacyState()
    },
    localRateLimiter: {
      consume: () => undefined
    },
    rerankCandidates: async ({ query, candidates }) => {
      rerankCalls.push({
        query,
        candidateIds: candidates.map((candidate) => candidate.candidateId)
      });
      return {
        selected: [
          {
            candidateId: "result-2",
            rank: 1,
            score: 0.95,
            reason: "Best direct evidence.",
            evidence: ["direct evidence"]
          },
          {
            candidateId: "result-1",
            rank: 2,
            score: 0.75,
            reason: "Relevant supporting evidence.",
            evidence: ["supporting evidence"]
          }
        ],
        rejected: [
          {
            candidateId: "result-3",
            reasonCode: "search_artifact",
            reason: "Search-result artifact."
          }
        ],
        metadata: {
          status: "ranked",
          model: "gpt-5.4-mini-test",
          candidateCount: 3,
          selected: [
            {
              candidateId: "result-2",
              rank: 1,
              score: 0.95,
              reason: "Best direct evidence.",
              evidence: ["direct evidence"]
            },
            {
              candidateId: "result-1",
              rank: 2,
              score: 0.75,
              reason: "Relevant supporting evidence.",
              evidence: ["supporting evidence"]
            }
          ],
          rejected: [
            {
              candidateId: "result-3",
              reasonCode: "search_artifact",
              reason: "Search-result artifact."
            }
          ]
        }
      };
    },
    crawlCandidate: async (candidate) => ({
      candidateId: candidate.candidateId,
      url: candidate.url,
      title: candidate.title,
      status: "success",
      markdown: `# ${candidate.title}`,
      httpStatus: 200,
      durationMs: 1,
      attempts: 1
    }),
    cleanupCandidates: async () => ({
      retained: [
        {
          candidateId: "result-2",
          evidenceExcerpt: "Best direct evidence.",
          citationUrl: "https://example.com/server",
          qualityScore: 0.95,
          reason: "Best direct evidence."
        }
      ],
      filtered: [],
      metadata: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 1,
        filteredSummary: { total: 0, byReason: {} }
      }
    })
  });

  const response = await pipeline({ query: "mcp runtime", n: 1 });

  assert.deepEqual(searchCalls, [{ query: "mcp runtime", limit: 20, privacySession: "local-session-test" }]);
  assert.deepEqual(rerankCalls, [
    {
      query: "mcp runtime",
      candidateIds: ["result-1", "result-2", "result-3"]
    }
  ]);
  assert.deepEqual(
    response.results.map((result) => result.url),
    ["https://example.com/server"]
  );
  assert.equal(response.results[0]?.evidenceExcerpt, "Best direct evidence.");
  assert.equal(response.status, "complete");
  assert.equal(response.meta.reranking.selected.length, 2);
  assert.equal(response.meta.reranking.rejected[0]?.candidateId, "result-3");
});

test("classic search intent keeps executed query fixed while shaping rerank, cleanup, and metadata", async () => {
  const searchCalls: Array<{ query: string; limit: number }> = [];
  const rerankCalls: Array<{ query: string; intent?: string }> = [];
  const cleanupCalls: Array<{ query: string; intent?: string }> = [];
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async (_config, options) => {
      searchCalls.push({ query: options.query, limit: options.limit });
      return candidates();
    },
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async ({ query, intent }) => {
      rerankCalls.push({ query, intent });
      return {
        selected: [
          {
            candidateId: "result-2",
            rank: 1,
            score: 0.95,
            reason: "Matches intent.",
            evidence: ["progress tokens"]
          }
        ],
        rejected: [],
        metadata: {
          status: "ranked",
          model: "gpt-5.4-mini-test",
          candidateCount: 3,
          selected: [
            {
              candidateId: "result-2",
              rank: 1,
              score: 0.95,
              reason: "Matches intent.",
              evidence: ["progress tokens"]
            }
          ],
          rejected: []
        }
      };
    },
    crawlCandidate: async (candidate) => ({
      candidateId: candidate.candidateId,
      url: candidate.url,
      title: candidate.title,
      status: "success",
      markdown: `# ${candidate.title}`,
      httpStatus: 200,
      durationMs: 1,
      attempts: 1
    }),
    cleanupCandidates: async ({ query, intent, candidates }) => {
      cleanupCalls.push({ query, intent });
      return {
        retained: [
          {
            candidateId: candidates[0]?.candidateId ?? "result-2",
            answerSnippet: "Progress notifications use structured progress tokens.",
            evidenceExcerpt: "Progress notifications include a progress token and stage.",
            citationUrl: candidates[0]?.url ?? "https://example.com/server",
            qualityScore: 0.93,
            intentMatch: "high",
            reason: "Directly answers the supplied intent."
          }
        ],
        filtered: [],
        metadata: {
          status: "cleaned",
          model: "gpt-5.4-mini-test",
          retainedCount: 1,
          filteredSummary: { total: 0, byReason: {} }
        }
      };
    }
  });

  const response = await pipeline({
    query: "mcp runtime",
    intent: "find stable progress-token docs",
    n: 1
  });

  assert.deepEqual(searchCalls, [{ query: "mcp runtime", limit: 20 }]);
  assert.deepEqual(rerankCalls, [{ query: "mcp runtime", intent: "find stable progress-token docs" }]);
  assert.deepEqual(cleanupCalls, [{ query: "mcp runtime", intent: "find stable progress-token docs" }]);
  assert.deepEqual(response.meta.semantic, { intent: "find stable progress-token docs" });
  assert.equal("generatedQuery" in (response.meta.semantic ?? {}), false);
  assert.equal(response.results[0]?.snippet, "Progress notifications use structured progress tokens.");
  assert.equal(response.results[0]?.intentMatch, "high");
});

test("search pipeline fails before outbound search when privacy rotation cannot be created", async () => {
  const searchCalls: SearchInput[] = [];
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async (_config, options) => {
      searchCalls.push({ query: options.query, n: options.limit });
      return candidates();
    },
    privacyRotation: {
      current: () => {
        throw new Error("privacy rotation state unavailable");
      }
    },
    localRateLimiter: {
      consume: () => undefined
    },
    rerankCandidates: async () => {
      throw new Error("rerank should not run");
    }
  });

  await assert.rejects(pipeline({ query: "mcp runtime", n: 2 }), /privacy rotation state unavailable/);
  assert.deepEqual(searchCalls, []);
});

test("search pipeline fails before outbound search when local rate limit is exhausted", async () => {
  const searchCalls: SearchInput[] = [];
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async (_config, options) => {
      searchCalls.push({ query: options.query, n: options.limit });
      return candidates();
    },
    privacyRotation: {
      current: () => privacyState()
    },
    localRateLimiter: {
      consume: () => {
        throw new Error("local search rate limit exceeded");
      }
    },
    rerankCandidates: async () => {
      throw new Error("rerank should not run");
    }
  });

  await assert.rejects(pipeline({ query: "mcp runtime", n: 2 }), /local search rate limit exceeded/);
  assert.deepEqual(searchCalls, []);
});

test("search pipeline propagates rerank failures without original-order results", async () => {
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async () => candidates(),
    rerankCandidates: async () => {
      throw new Error("OpenAI rerank failed");
    }
  });

  await assert.rejects(pipeline({ query: "mcp runtime", n: 2 }), /OpenAI rerank failed/);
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
      total: 6,
      message: "SEARCH_START",
      _meta: { stage: "SEARCH_START" }
    }
  });
});

function config() {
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
    crawl4aiUrl: "http://crawl4ai:11235",
    crawlTimeoutMs: 20000,
    crawlConcurrency: 3,
    crawlMaxPages: 5
  };
}

function emptyResponse(status: "partial" | "empty"): SearchPipelineResponse {
  return {
    schemaVersion: "v1",
    status,
    query: "mcp runtime",
    count: status === "partial" ? 1 : 0,
    results: [],
    meta: {
      search: {
        upstream: "searxng",
        candidateCount: 0,
        requestedCount: 2
      },
      reranking: {
        status: "ranked",
        model: "gpt-5.4-mini-test",
        candidateCount: 0,
        selected: [],
        rejected: []
      },
      crawling: {
        attemptedCount: 0,
        succeededCount: 0,
        failedCount: 0,
        candidates: []
      },
      cleanup: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 0,
        filteredSummary: { total: 0, byReason: {} }
      },
      counts: {
        requested: 2,
        returned: status === "partial" ? 1 : 0,
        searched: 0,
        rerankedSelected: 0,
        crawlAttempted: 0,
        crawlSucceeded: 0,
        crawlFailed: 0,
        crawlRetried: 0,
        fallbackCrawled: 0,
        cleanupRetained: 0,
        cleanupFiltered: 0,
        cleanupFailed: 0
      }
    }
  };
}

function privacyState() {
  return {
    bucket: 494050,
    generationId: "local-generation-test",
    sessionId: "local-session-test",
    cookieJarId: "local-cookie-jar-test",
    userAgentProfile: "WebsearchMCP/1.0 LocalResearch",
    cacheNamespace: "local-cache-test",
    delayMs: 0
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

function reranked() {
  const selected = [
    {
      candidateId: "result-2",
      rank: 1,
      score: 0.95,
      reason: "Best direct evidence.",
      evidence: ["direct evidence"]
    },
    {
      candidateId: "result-1",
      rank: 2,
      score: 0.75,
      reason: "Relevant supporting evidence.",
      evidence: ["supporting evidence"]
    }
  ];

  return {
    selected,
    rejected: [
      {
        candidateId: "result-3",
        reasonCode: "search_artifact" as const,
        reason: "Search-result artifact."
      }
    ],
    metadata: {
      status: "ranked" as const,
      model: "gpt-5.4-mini-test",
      candidateCount: 3,
      selected,
      rejected: [
        {
          candidateId: "result-3",
          reasonCode: "search_artifact" as const,
          reason: "Search-result artifact."
        }
      ]
    }
  };
}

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
