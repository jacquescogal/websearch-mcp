import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createSearchLifecycleLogger,
  createCrawlUrlLifecycleLogger,
  createSearchRequestId,
  queryHash,
  urlHash,
  type SearchLogEvent
} from "../src/mcp/logging.js";
import { WebsearchErrorCode } from "../src/mcp/errors.js";

test("queryHash is stable and does not expose raw query text", () => { // not include
  const rawQuery = "raw query secret"; // fixture
  const first = queryHash(rawQuery);
  const second = queryHash(rawQuery);

  assert.equal(first, second);
  assert.match(first, /^[a-f0-9]{16}$/);
  assert.equal(first.includes(rawQuery), false);
});

test("structured search lifecycle logs include safe fields and redact sensitive fixtures", () => {
  const events: SearchLogEvent[] = [];
  let now = 1000;
  const logger = createSearchLifecycleLogger({
    query: "raw query secret", // fixture
    requested: 2,
    requestId: "req-test",
    now: () => now,
    sink: (event) => events.push(event)
  });

  logger.start();
  now = 1025;
  logger.stage({
    stage: "SEARCH_RESULTS",
    counts: { searched: 5 }
  });
  now = 1070;
  logger.complete({
    status: "partial",
    counts: {
      requested: 2,
      returned: 1,
      searched: 5,
      rerankedSelected: 2,
      crawlAttempted: 2,
      crawlSucceeded: 1,
      crawlFailed: 1,
      crawlRetried: 1,
      fallbackCrawled: 1,
      cleanupRetained: 1,
      cleanupFiltered: 1,
      cleanupFailed: 0
    }
  });

  assert.deepEqual(
    events.map((event) => event.event),
    ["search.start", "search.stage", "search.complete"]
  );
  assert.equal(events[0]?.requestId, "req-test");
  assert.equal(events[0]?.tool, "search");
  assert.equal(events[0]?.queryHash, queryHash("raw query secret")); // fixture
  assert.equal(events[1]?.stage, "SEARCH_RESULTS");
  assert.equal(events[1]?.durationMs, 25);
  assert.equal(events[2]?.status, "partial");
  assert.equal(events[2]?.requested, 2);
  assert.equal(events[2]?.returned, 1);
  assert.equal(events[2]?.crawlFailed, 1);
  assert.equal(events[2]?.cleanupFiltered, 1);

  const serialized = JSON.stringify(events);
  assert.equal(serialized.includes("raw query secret"), false); // absent
  assert.equal(serialized.includes("raw markdown secret"), false);
  assert.equal(serialized.includes("cleaned excerpt secret"), false);
  assert.equal(serialized.includes("sk-test-secret"), false);
});

test("failure logs include typed code without raw upstream messages", () => {
  const events: SearchLogEvent[] = [];
  const logger = createSearchLifecycleLogger({
    query: "raw query secret", // fixture
    requested: 1,
    requestId: "req-fail",
    sink: (event) => events.push(event)
  });

  logger.failure({
    stage: "rerank",
    errorCode: WebsearchErrorCode.RerankModelError,
    retryable: true,
    safeMessage: "Reranking failed; retry later."
  });

  const firstEvent = events[0];
  assert.ok(firstEvent);
  const { durationMs, ...event } = firstEvent;
  assert.equal(typeof durationMs, "number");
  assert.ok(durationMs >= 0);
  assert.deepEqual(event, {
    event: "search.failed",
    requestId: "req-fail",
    tool: "search",
    queryHash: queryHash("raw query secret"), // fixture
    stage: "rerank",
    status: "failed",
    requested: 1,
    errorCode: WebsearchErrorCode.RerankModelError,
    retryable: true,
    safeMessage: "Reranking failed; retry later."
  });
  assert.equal(JSON.stringify(events).includes("raw upstream provider message"), false);
});

test("semantic lifecycle logs use tool-disambiguating events without raw intent or generated query", () => {
  const events: SearchLogEvent[] = [];
  const logger = createSearchLifecycleLogger({
    query: "raw semantic intent secret", // fixture
    requested: 1,
    requestId: "req-semantic",
    tool: "semantic_search",
    sink: (event) => events.push(event)
  });

  logger.start();
  logger.stage({ stage: "QUERY_GENERATED" });
  logger.complete({
    status: "complete",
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
    }
  });

  assert.deepEqual(
    events.map((event) => event.event),
    ["semantic_search.start", "semantic_search.stage", "semantic_search.complete"]
  );
  assert.equal(events[0]?.tool, "semantic_search");
  assert.equal(events[1]?.stage, "QUERY_GENERATED");
  const serialized = JSON.stringify(events);
  assert.equal(serialized.includes("raw semantic intent secret"), false);
  assert.equal(serialized.includes("generated query secret"), false);
});

test("request IDs are generated with a stable prefix", () => {
  assert.match(createSearchRequestId(), /^search_[a-f0-9-]+$/);
});

test("crawl_url lifecycle logs hash URLs and omit raw URL and cleaned text", () => {
  const events: SearchLogEvent[] = [];
  const rawUrl = "https://example.com/private?token=secret";
  const logger = createCrawlUrlLifecycleLogger({
    url: rawUrl,
    requestId: "crawl-url-test",
    sink: (event) => events.push(event)
  });

  logger.start();
  logger.stage({
    stage: "CRAWL_URL_FETCHED",
    counts: {
      crawlAttempted: 1,
      crawlSucceeded: 1
    }
  });
  logger.complete({
    status: "complete",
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
  });

  assert.deepEqual(
    events.map((event) => event.event),
    ["crawl_url.start", "crawl_url.stage", "crawl_url.complete"]
  );
  assert.equal(events[0]?.tool, "crawl_url");
  assert.equal(events[0]?.urlHash, urlHash(rawUrl));
  assert.equal(events[0]?.queryHash, undefined);
  assert.equal(events[1]?.crawlSucceeded, 1);
  assert.equal(events[2]?.status, "complete");

  const serialized = JSON.stringify(events);
  assert.equal(serialized.includes(rawUrl), false);
  assert.equal(serialized.includes("Cleaned private body"), false);
  assert.equal(serialized.includes("raw markdown secret"), false);
});
