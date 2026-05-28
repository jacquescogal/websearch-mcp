import assert from "node:assert/strict";
import { test } from "node:test";

import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";

import {
  toMcpSearchError,
  toMcpUrlCrawlError,
  WebsearchErrorCode,
  type WebsearchErrorData
} from "../src/mcp/errors.js";
import { CleanupConfigurationError, CleanupModelError } from "../src/search/cleanup.js";
import { RerankConfigurationError, RerankModelError } from "../src/search/reranker.js";
import {
  SemanticQueryConfigurationError,
  SemanticQueryInvariantError,
  SemanticQueryModelError
} from "../src/search/semantic-query.js";
import {
  UrlCleanupConfigurationError,
  UrlCleanupInvariantError,
  UrlCleanupModelError
} from "../src/search/url-cleanup.js";
import { UrlValidationError } from "../src/search/url-validation.js";

test("maps known search failures to stable safe MCP error data", () => {
  const cases = [
    {
      error: new RerankConfigurationError("OPENAI_API_KEY is required for OpenAI reranking"),
      expectedCode: WebsearchErrorCode.RerankConfigError,
      expectedStage: "rerank",
      retryable: false
    },
    {
      error: new RerankModelError("OpenAI rerank failed: provider raw message with sk-test-secret"),
      expectedCode: WebsearchErrorCode.RerankModelError,
      expectedStage: "rerank",
      retryable: true
    },
    {
      error: new CleanupConfigurationError("OPENAI_API_KEY is required for OpenAI cleanup"),
      expectedCode: WebsearchErrorCode.CleanupConfigError,
      expectedStage: "cleanup",
      retryable: false
    },
    {
      error: new CleanupModelError("OpenAI cleanup failed: provider raw message with https://example.com/private"),
      expectedCode: WebsearchErrorCode.CleanupModelError,
      expectedStage: "cleanup",
      retryable: true
    },
    {
      error: new SemanticQueryConfigurationError("OPENAI_API_KEY is required for semantic query generation"),
      expectedCode: WebsearchErrorCode.QueryGenerationConfigError,
      expectedStage: "query_generation",
      retryable: false
    },
    {
      error: new SemanticQueryModelError("OpenAI semantic query generation failed: provider raw message with sk-test-secret"),
      expectedCode: WebsearchErrorCode.QueryGenerationModelError,
      expectedStage: "query_generation",
      retryable: true
    },
    {
      error: new SemanticQueryInvariantError("semantic query model returned invalid structured output"),
      expectedCode: WebsearchErrorCode.QueryGenerationOutputInvalid,
      expectedStage: "query_generation",
      retryable: false
    },
    {
      error: new Error("local search rate limit exceeded"),
      expectedCode: WebsearchErrorCode.RateLimited,
      expectedStage: "rate_limit",
      retryable: true
    }
  ];

  for (const item of cases) {
    const mapped = toMcpSearchError(item.error, "unknown");
    assert.ok(mapped instanceof McpError);
    assert.equal(mapped.code, ErrorCode.InternalError);
    assert.deepEqual(mapped.data, {
      errorCode: item.expectedCode,
      stage: item.expectedStage,
      retryable: item.retryable,
      safeMessage: assertSafeMessage(mapped.data)
    });
  }
});

test("unknown search failures use a safe fallback message", () => {
  const mapped = toMcpSearchError(new Error("raw provider message for https://example.com/private"), "search");
  const data = mapped.data as WebsearchErrorData;

  assert.equal(data.errorCode, WebsearchErrorCode.UnknownSearchError);
  assert.equal(data.stage, "search");
  assert.equal(data.retryable, false);
  assert.equal(data.safeMessage, "Search failed before results could be returned.");
});

test("maps URL crawl failures to stable safe MCP error data", () => {
  const cases = [
    {
      error: new UrlValidationError("raw invalid URL http://127.0.0.1"),
      expectedCode: WebsearchErrorCode.UrlValidationError,
      expectedStage: "validation",
      retryable: false
    },
    {
      error: new Error("crawl4ai crawl failed with HTTP 503 for https://example.com/private"),
      expectedCode: WebsearchErrorCode.UrlCrawlBackendError,
      expectedStage: "crawl",
      retryable: true
    },
    {
      error: new UrlCleanupConfigurationError("OPENAI_API_KEY is required for OpenAI URL cleanup"),
      expectedCode: WebsearchErrorCode.UrlCleanupConfigError,
      expectedStage: "cleanup",
      retryable: false
    },
    {
      error: new UrlCleanupModelError("OpenAI URL cleanup failed: provider raw message with sk-test-secret"),
      expectedCode: WebsearchErrorCode.UrlCleanupModelError,
      expectedStage: "cleanup",
      retryable: true
    },
    {
      error: new UrlCleanupInvariantError("URL cleanup model returned invalid structured output"),
      expectedCode: WebsearchErrorCode.UrlCleanupOutputInvalid,
      expectedStage: "cleanup",
      retryable: false
    }
  ];

  for (const item of cases) {
    const mapped = toMcpUrlCrawlError(item.error, "crawl");
    assert.ok(mapped instanceof McpError);
    assert.equal(mapped.code, ErrorCode.InternalError);
    assert.deepEqual(mapped.data, {
      errorCode: item.expectedCode,
      stage: item.expectedStage,
      retryable: item.retryable,
      safeMessage: assertSafeMessage(mapped.data)
    });
  }
});

function assertSafeMessage(data: unknown): string {
  assert.ok(data && typeof data === "object");
  const safeMessage = (data as Partial<WebsearchErrorData>).safeMessage;
  assert.ok(typeof safeMessage === "string");
  assert.equal(safeMessage.includes("OPENAI_API_KEY"), false); // absent
  assert.equal(safeMessage.includes("sk-test-secret"), false);
  assert.equal(safeMessage.includes("https://example.com/private"), false);
  assert.equal(safeMessage.includes("provider raw message"), false);
  return safeMessage;
}
