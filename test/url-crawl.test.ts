import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { createUrlCrawlPipeline } from "../src/search/url-crawl.js";
import { UrlCleanupModelError } from "../src/search/url-cleanup.js";
import { UrlValidationError } from "../src/search/url-validation.js";
import type { CrawlCandidate, CrawledCandidate } from "../src/search/types.js";

test("url crawl validates the URL before crawling", async () => {
  let calls = 0;
  const pipeline = createUrlCrawlPipeline(config(), {
    crawlCandidate: async () => {
      calls += 1;
      throw new Error("should not crawl");
    }
  });

  await assert.rejects(pipeline({ url: "http://127.0.0.1/private" }), UrlValidationError);
  assert.equal(calls, 0);
});

test("url crawl returns source crawl metadata without search or rerank", async () => {
  const seen: CrawlCandidate[] = [];
  const progress: unknown[] = [];
  const pipeline = createUrlCrawlPipeline(config(), {
    crawlCandidate: async (candidate) => {
      seen.push(candidate);
      return success(candidate, "# Profile");
    },
    cleanupUrlContent: async ({ url, crawled }) => {
      return cleanup(url, crawled.title, "# Profile\n\nClean body text that preserves the page heading and useful source text.");
    }
  });

  const response = await pipeline(
    { url: " https://example.com/profile " },
    {
      onProgress: (event) => {
        progress.push(event);
      }
    }
  );

  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0], {
    candidateId: "url-1",
    url: "https://example.com/profile",
    title: "https://example.com/profile",
    rank: 1,
    score: 1
  });
  assert.equal(response.schemaVersion, "v1");
  assert.equal(response.status, "complete");
  assert.equal(response.sourceUrl, "https://example.com/profile");
  assert.match(response.cleanedText ?? "", /^# Profile/);
  assert.equal(response.meta.crawling.succeededCount, 1);
  assert.equal(response.meta.crawling.candidates[0]?.httpStatus, 200);
  assert.equal(response.meta.cleanup.status, "cleaned");
  assert.equal(response.meta.cleanup.model, "gpt-5.4-mini-test");
  assert.deepEqual(response.meta.counts, {
    crawlAttempted: 1,
    crawlSucceeded: 1,
    crawlFailed: 0,
    crawlRetried: 0,
    cleanupSucceeded: 1,
    cleanupRetained: 1,
    cleanupFiltered: 0,
    cleanupFailed: 0
  });
  assert.deepEqual(
    progress.map((event) => (event as { stage: string }).stage),
    ["CRAWL_COMPLETE", "CLEANUP_COMPLETE", "URL_CRAWL_COMPLETE"]
  );
});

test("url crawl retries transient crawl failures once", async () => {
  let calls = 0;
  const pipeline = createUrlCrawlPipeline(config(), {
    crawlCandidate: async (candidate) => {
      calls += 1;
      if (calls === 1) {
        throw new Error("crawl4ai crawl failed with HTTP 503");
      }
      return success(candidate, "# Retried", 1);
    },
    cleanupUrlContent: async ({ url, crawled }) => cleanup(url, crawled.title, "# Retried\n\nCleaned after retry.")
  });

  const response = await pipeline({ url: "https://example.com/retry" });

  assert.equal(calls, 2);
  assert.equal(response.status, "complete");
  assert.equal(response.meta.crawling.candidates[0]?.attempts, 2);
  assert.equal(response.meta.counts.crawlRetried, 1);
});

test("url crawl returns empty when cleanup succeeds with no page body", async () => {
  const pipeline = createUrlCrawlPipeline(config(), {
    crawlCandidate: async (candidate) => success(candidate, "# Empty shell"),
    cleanupUrlContent: async ({ url, crawled }) => cleanup(url, crawled.title, "")
  });

  const response = await pipeline({ url: "https://example.com/empty" });

  assert.equal(response.status, "empty");
  assert.equal(response.cleanedText, "");
  assert.equal(response.meta.counts.cleanupSucceeded, 1);
});

test("url crawl propagates cleanup model failures without returning raw markdown", async () => {
  const pipeline = createUrlCrawlPipeline(config(), {
    crawlCandidate: async (candidate) => success(candidate, "# Raw secret markdown"),
    cleanupUrlContent: async () => {
      throw new UrlCleanupModelError("OpenAI URL cleanup failed: provider unavailable");
    }
  });

  await assert.rejects(
    pipeline({ url: "https://example.com/fails-cleanup" }),
    (error) => error instanceof UrlCleanupModelError
  );
});

test("url crawl reports empty metadata when the crawl fails", async () => {
  const pipeline = createUrlCrawlPipeline(config(), {
    crawlCandidate: async () => {
      throw new Error("crawl4ai crawl failed with HTTP 404");
    }
  });

  const response = await pipeline({ url: "https://example.com/missing" });

  assert.equal(response.status, "empty");
  assert.equal(response.meta.crawling.failedCount, 1);
  assert.equal(response.meta.crawling.candidates[0]?.attempts, 2);
  assert.equal(response.meta.crawling.candidates[0]?.failureReason, "http_error");
  assert.equal(response.meta.counts.crawlRetried, 1);
  assert.equal(response.meta.cleanup.status, "not_run");
});

test("url crawl module stays independent from search and rerank layers", async () => {
  const source = await readFile(new URL("../src/search/url-crawl.ts", import.meta.url), "utf8");

  assert.equal(source.includes("searchSearxng"), false);
  assert.equal(source.includes("rerankCandidates"), false);
});

function success(candidate: CrawlCandidate, markdown: string, attempts = 1): CrawledCandidate {
  return {
    candidateId: candidate.candidateId,
    url: candidate.url,
    title: candidate.title,
    status: "success",
    markdown,
    httpStatus: 200,
    durationMs: 12,
    attempts
  };
}

function cleanup(url: string, title: string, cleanedText: string) {
  return {
    cleanedText,
    title,
    metadata: {
      status: "cleaned" as const,
      model: "gpt-5.4-mini-test",
      retainedCount: cleanedText.trim().length > 0 ? 1 : 0,
      filterSummary: {
        removed: []
      }
    }
  };
}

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
