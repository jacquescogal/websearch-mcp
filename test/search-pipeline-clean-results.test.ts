import assert from "node:assert/strict";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { createSearchPipeline } from "../src/search/pipeline.js";
import type { SearchCandidate } from "../src/search/types.js";

test("pipeline crawls only selected reranked candidates after reranking and honors crawl max pages", async () => {
  const events: string[] = [];
  const crawledIds: string[] = [];
  const pipeline = createSearchPipeline({ ...config(), crawlMaxPages: 1 }, {
    searchSearxng: async () => {
      events.push("search");
      return candidates();
    },
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async ({ candidates }) => {
      events.push(`rerank:${candidates.map((candidate) => candidate.candidateId).join(",")}`);
      return reranked();
    },
    crawlCandidate: async (candidate) => {
      events.push(`crawl:${candidate.candidateId}`);
      crawledIds.push(candidate.candidateId);
      return {
        candidateId: candidate.candidateId,
        url: candidate.url,
        title: candidate.title,
        status: "success",
        markdown: `# ${candidate.title}`,
        httpStatus: 200,
        durationMs: 3,
        attempts: 1
      };
    }
  });

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.deepEqual(events, ["search", "rerank:result-1,result-2,result-3", "crawl:result-2"]);
  assert.deepEqual(crawledIds, ["result-2"]);
  assert.deepEqual(response.crawlCandidates.map((candidate) => candidate.candidateId), ["result-2", "result-1"]);
  assert.equal(response.meta.crawling.attemptedCount, 1);
  assert.equal(response.meta.crawling.succeededCount, 1);
  assert.equal(response.meta.crawling.failedCount, 0);
});

test("pipeline retries transient crawl failures once and keeps failed crawls metadata-only", async () => {
  const attemptsById = new Map<string, number>();
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async () => candidates(),
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async () => reranked(),
    crawlCandidate: async (candidate) => {
      const attempts = (attemptsById.get(candidate.candidateId) ?? 0) + 1;
      attemptsById.set(candidate.candidateId, attempts);
      if (candidate.candidateId === "result-2") {
        return {
          candidateId: candidate.candidateId,
          url: candidate.url,
          title: candidate.title,
          status: "failed",
          failureReason: "timeout",
          durationMs: 1,
          attempts
        };
      }
      return {
        candidateId: candidate.candidateId,
        url: candidate.url,
        title: candidate.title,
        status: "success",
        markdown: "# usable page",
        httpStatus: 200,
        durationMs: 2,
        attempts
      };
    }
  });

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.equal(attemptsById.get("result-2"), 2);
  assert.equal(response.meta.crawling.attemptedCount, 2);
  assert.equal(response.meta.crawling.succeededCount, 1);
  assert.equal(response.meta.crawling.failedCount, 1);
  assert.deepEqual(
    response.meta.crawling.candidates.map((candidate) => ({
      candidateId: candidate.candidateId,
      status: candidate.status,
      attempts: candidate.attempts
    })),
    [
      { candidateId: "result-2", status: "failed", attempts: 2 },
      { candidateId: "result-1", status: "success", attempts: 1 }
    ]
  );
  assert.ok(!response.results.some((result) => result.candidateId === "result-2"));
});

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
    crawlTimeoutMs: 20000,
    crawlConcurrency: 2,
    crawlMaxPages: 5,
    openaiApiKey: "test-key",
    openaiRerankModel: "gpt-5.4-mini-test",
    openaiTimeoutMs: 30000,
    openaiMaxOutputTokens: 1200,
    privacyMaxDelayMs: 250,
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10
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
      title: "Search result page",
      url: "https://example.com/search?q=mcp",
      snippet: "Search result artifact.",
      source: { upstream: "searxng", engine: "duckduckgo", score: 0.1 },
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
