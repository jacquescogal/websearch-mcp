import assert from "node:assert/strict";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { RuntimeConfig } from "../src/config.js";
import { WebsearchErrorCode } from "../src/mcp/errors.js";
import { createCrawlUrlInputSchema, registerCrawlUrlTool } from "../src/mcp/tools/crawl-url.js";
import { UrlCleanupModelError } from "../src/search/url-cleanup.js";
import type { UrlCrawlPipeline, UrlCrawlResponse } from "../src/search/types.js";
import { UrlValidationError } from "../src/search/url-validation.js";

test("crawl_url input schema accepts exactly one trimmed URL", () => {
  const schema = createCrawlUrlInputSchema();

  assert.deepEqual(schema.parse({ url: " https://example.com/page " }), {
    url: "https://example.com/page"
  });
  assert.throws(() => schema.parse({ url: "   " }), /url/i);
});

test("registerCrawlUrlTool registers crawl_url and returns structured plus JSON text content", async () => {
  let registeredName = "";
  let definition: { title?: string; description?: string } | undefined;
  let handler: ((input: { url: string }, extra: ProgressExtra) => Promise<unknown>) | undefined;
  const server = {
    registerTool: (name: string, registeredDefinition: unknown, registeredHandler: typeof handler) => {
      registeredName = name;
      definition = registeredDefinition as typeof definition;
      handler = registeredHandler;
    }
  } as unknown as McpServer;
  const notifications: unknown[] = [];

  registerCrawlUrlTool(server, config(), successPipeline(), { logSink: () => undefined });

  assert.equal(registeredName, "crawl_url");
  assert.equal(definition?.title, "Crawl URL");
  assert.match(definition?.description ?? "", /without search or rerank/i);
  assert.ok(handler);

  const result = (await handler(
    { url: "https://example.com/page" },
    progressExtra(notifications)
  )) as ToolResult;

  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.status, "complete");
  assert.equal(result.structuredContent.cleanedText, "# Page\n\nClean body");
  assert.deepEqual(JSON.parse(result.content[0]?.text ?? "{}"), result.structuredContent);
  assert.deepEqual(progressStages(notifications), [
    "CRAWL_URL_START",
    "CRAWL_URL_FETCHED",
    "CRAWL_URL_CLEANED",
    "CRAWL_URL_COMPLETE"
  ]);
});

test("crawl_url validation failure returns typed safe MCP error and failed progress", async () => {
  const { handler, notifications } = registerWithPipeline(async () => {
    throw new UrlValidationError("raw bad URL http://127.0.0.1");
  });

  const result = (await handler({ url: "http://127.0.0.1" }, progressExtra(notifications))) as ErrorToolResult;

  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.errorCode, WebsearchErrorCode.UrlValidationError);
  assert.equal(result.structuredContent.stage, "validation");
  assert.equal(result.structuredContent.retryable, false);
  assert.equal(result.structuredContent.safeMessage.includes("127.0.0.1"), false);
  assert.equal(result.structuredContent.cleanedText, undefined);
  assert.deepEqual(progressStages(notifications), ["CRAWL_URL_START", "CRAWL_URL_FAILED"]);
});

test("crawl_url cleanup model failure returns typed error without cleanedText", async () => {
  const { handler, notifications } = registerWithPipeline(async () => {
    throw new UrlCleanupModelError("OpenAI URL cleanup failed: raw provider https://example.com/private");
  });

  const result = (await handler({ url: "https://example.com/private" }, progressExtra(notifications))) as ErrorToolResult;

  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.errorCode, WebsearchErrorCode.UrlCleanupModelError);
  assert.equal(result.structuredContent.stage, "cleanup");
  assert.equal(result.structuredContent.retryable, true);
  assert.equal(result.structuredContent.cleanedText, undefined);
  assert.deepEqual(progressStages(notifications), ["CRAWL_URL_START", "CRAWL_URL_FAILED"]);
});

function registerWithPipeline(pipeline: UrlCrawlPipeline) {
  let handler: ((input: { url: string }, extra: ProgressExtra) => Promise<unknown>) | undefined;
  const notifications: unknown[] = [];
  const server = {
    registerTool: (_name: string, _definition: unknown, registeredHandler: typeof handler) => {
      handler = registeredHandler;
    }
  } as unknown as McpServer;

  registerCrawlUrlTool(server, config(), pipeline, { logSink: () => undefined });
  assert.ok(handler);
  return { handler, notifications };
}

function successPipeline(): UrlCrawlPipeline {
  return async (_input, context) => {
    const response = responseFixture();
    await context?.onProgress?.({
      stage: "CRAWL_COMPLETE",
      counts: response.meta.counts
    });
    await context?.onProgress?.({
      stage: "CLEANUP_COMPLETE",
      counts: response.meta.counts
    });
    await context?.onProgress?.({
      stage: "URL_CRAWL_COMPLETE",
      status: response.status,
      counts: response.meta.counts
    });
    return response;
  };
}

function responseFixture(): UrlCrawlResponse {
  return {
    schemaVersion: "v1",
    status: "complete",
    sourceUrl: "https://example.com/page",
    title: "Page",
    cleanedText: "# Page\n\nClean body",
    meta: {
      sourceUrl: "https://example.com/page",
      crawling: {
        attemptedCount: 1,
        succeededCount: 1,
        failedCount: 0,
        candidates: [
          {
            candidateId: "url-1",
            url: "https://example.com/page",
            title: "Page",
            status: "success",
            httpStatus: 200,
            durationMs: 10,
            attempts: 1
          }
        ]
      },
      cleanup: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 1,
        filterSummary: { removed: [] }
      },
      counts: {
        crawlAttempted: 1,
        crawlSucceeded: 1,
        crawlFailed: 0,
        crawlRetried: 0,
        cleanupSucceeded: 1,
        cleanupRetained: 1,
        cleanupFiltered: 0,
        cleanupFailed: 0
      }
    }
  };
}

function progressExtra(notifications: unknown[]): ProgressExtra {
  return {
    _meta: { progressToken: "token-1" },
    sendNotification: async (notification: unknown) => {
      notifications.push(notification);
    }
  };
}

function progressStages(notifications: unknown[]): string[] {
  return notifications.map(
    (notification) =>
      ((notification as { params?: { _meta?: { stage?: string } } }).params?._meta?.stage ?? "")
  );
}

type ProgressExtra = {
  _meta: { progressToken: string };
  sendNotification: (notification: unknown) => Promise<void>;
};

type ToolResult = {
  content: Array<{ text: string }>;
  structuredContent: UrlCrawlResponse;
  isError?: boolean;
};

type ErrorToolResult = {
  content: Array<{ text: string }>;
  structuredContent: {
    errorCode: string;
    stage: string;
    retryable: boolean;
    safeMessage: string;
    cleanedText?: string;
  };
  isError: boolean;
};

function config(): RuntimeConfig {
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
    crawlTimeoutMs: 10000,
    crawlConcurrency: 3,
    crawlMaxPages: 5,
    openaiApiKey: "test-key",
    openaiTimeoutMs: 30000,
    openaiMaxOutputTokens: 1200,
    openaiNoiseModel: "gpt-5.4-mini-test",
    cleanExcerptMaxChars: 2000,
    cleanDebugContentMaxChars: 12000,
    debugMetadataEnabled: false,
    privacyMaxDelayMs: 250,
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10
  };
}
