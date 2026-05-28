import assert from "node:assert/strict";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { CleanupModelError } from "../src/search/cleanup.js";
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
    },
    cleanupCandidates: async () => ({
      retained: [
        {
          candidateId: "result-2",
          evidenceExcerpt: "Clean evidence.",
          citationUrl: "https://example.com/server",
          qualityScore: 0.9,
          reason: "Clean enough."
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

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.deepEqual(events, ["search", "rerank:result-1,result-2,result-3", "crawl:result-2"]);
  assert.deepEqual(crawledIds, ["result-2"]);
  assert.deepEqual(response.meta.debug, undefined);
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
    },
    cleanupCandidates: async ({ candidates }) => ({
      retained: candidates
        .filter((candidate) => candidate.status === "success")
        .map((candidate) => ({
          candidateId: candidate.candidateId,
          evidenceExcerpt: "Clean usable evidence.",
          citationUrl: candidate.url,
          qualityScore: 0.8,
          reason: "Usable after crawl."
        })),
      filtered: candidates
        .filter((candidate) => candidate.status === "failed")
        .map((candidate) => ({
          candidateId: candidate.candidateId,
          reasonCode: "crawl_failed",
          reason: "Crawl failed."
        })),
      metadata: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: candidates.filter((candidate) => candidate.status === "success").length,
        filteredSummary: {
          total: candidates.filter((candidate) => candidate.status === "failed").length,
          byReason: { crawl_failed: candidates.filter((candidate) => candidate.status === "failed").length }
        }
      }
    })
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
  assert.ok(!response.results.some((result) => result.url === "https://example.com/server"));
});

test("pipeline assembles clean evidence results without normal full-page markdown", async () => {
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async () => candidates(),
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async () => reranked(),
    crawlCandidate: async (candidate) => ({
      candidateId: candidate.candidateId,
      url: candidate.url,
      title: candidate.title,
      status: "success",
      markdown: `# ${candidate.title}\nFULL MARKDOWN SHOULD STAY OUT OF NORMAL RESULTS`,
      httpStatus: 200,
      durationMs: 2,
      attempts: 1
    }),
    cleanupCandidates: async () => ({
      retained: [
        {
          candidateId: "result-2",
          evidenceExcerpt: "Clean evidence from the page.",
          citationUrl: "https://example.com/server",
          qualityScore: 0.94,
          reason: "Direct evidence."
        }
      ],
      filtered: [
        {
          candidateId: "result-1",
          reasonCode: "low_information",
          reason: "Too thin for the query."
        }
      ],
      metadata: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 1,
        filteredSummary: {
          total: 1,
          byReason: { low_information: 1 }
        }
      }
    })
  });

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.equal(response.status, "partial");
  assert.equal(response.count, 1);
  assert.deepEqual(response.results, [
    {
      rank: 1,
      title: "MCP server docs",
      url: "https://example.com/server",
      snippet: "MCP server runtime documentation.",
      evidenceExcerpt: "Clean evidence from the page.",
      citationUrl: "https://example.com/server",
      source: "searxng",
      score: 0.95,
      crawlStatus: "success"
    }
  ]);
  assert.equal(JSON.stringify(response.results).includes("FULL MARKDOWN"), false);
  assert.equal(response.meta.cleanup.filteredSummary.total, 1);
  assert.deepEqual(response.meta.cleanup.filteredSummary.byReason, { low_information: 1 });
  assert.equal(response.meta.debug, undefined);
});

test("pipeline exposes full cleaned markdown only in capped debug metadata", async () => {
  const pipeline = createSearchPipeline(
    { ...config(), debugMetadataEnabled: true, cleanDebugContentMaxChars: 12 },
    {
      searchSearxng: async () => candidates(),
      privacyRotation: { current: () => privacyState() },
      localRateLimiter: { consume: () => undefined },
      rerankCandidates: async () => reranked(),
      crawlCandidate: async (candidate) => ({
        candidateId: candidate.candidateId,
        url: candidate.url,
        title: candidate.title,
        status: "success",
        markdown: `# ${candidate.title}\nfull markdown text`,
        httpStatus: 200,
        durationMs: 2,
        attempts: 1
      }),
      cleanupCandidates: async () => ({
        retained: [
          {
            candidateId: "result-2",
            evidenceExcerpt: "Clean evidence.",
            citationUrl: "https://example.com/server",
            qualityScore: 0.94,
            reason: "Direct evidence."
          }
        ],
        filtered: [],
        metadata: {
          status: "cleaned",
          model: "gpt-5.4-mini-test",
          retainedCount: 1,
          filteredSummary: {
            total: 0,
            byReason: {}
          }
        }
      })
    }
  );

  const response = await pipeline({ query: "mcp runtime", n: 1 });

  assert.equal(response.status, "complete");
  assert.equal(response.meta.debug?.cleanedContent?.[0]?.candidateId, "result-2");
  assert.equal(response.meta.debug?.cleanedContent?.[0]?.markdown, "# MCP server");
  assert.equal(response.meta.debug?.filteredCandidates, undefined);
});

test("pipeline fallback crawls additional reranked candidates to satisfy requested clean count", async () => {
  const events: string[] = [];
  const cleanupCalls: string[][] = [];
  const pipeline = createSearchPipeline({ ...config(), crawlMaxPages: 3 }, {
    searchSearxng: async () => fallbackCandidates(),
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async () => fallbackReranked(),
    crawlCandidate: async (candidate) => {
      events.push(`crawl:${candidate.candidateId}`);
      return {
        candidateId: candidate.candidateId,
        url: candidate.url,
        title: candidate.title,
        status: "success",
        markdown: `# ${candidate.title}`,
        httpStatus: 200,
        durationMs: 1,
        attempts: 1
      };
    },
    cleanupCandidates: async ({ candidates }) => {
      cleanupCalls.push(candidates.map((candidate) => candidate.candidateId));
      return {
        retained: candidates
          .filter((candidate) => candidate.candidateId === "result-1" || candidate.candidateId === "result-3")
          .map((candidate) => ({
            candidateId: candidate.candidateId,
            evidenceExcerpt: `Clean evidence for ${candidate.candidateId}.`,
            citationUrl: candidate.url,
            qualityScore: 0.9,
            reason: "Useful evidence."
          })),
        filtered: candidates
          .filter((candidate) => candidate.candidateId === "result-2")
          .map((candidate) => ({
            candidateId: candidate.candidateId,
            reasonCode: "low_information",
            reason: "Not enough evidence."
          })),
        metadata: {
          status: "cleaned",
          model: "gpt-5.4-mini-test",
          retainedCount: candidates.filter(
            (candidate) => candidate.candidateId === "result-1" || candidate.candidateId === "result-3"
          ).length,
          filteredSummary: {
            total: candidates.filter((candidate) => candidate.candidateId === "result-2").length,
            byReason: { low_information: candidates.filter((candidate) => candidate.candidateId === "result-2").length }
          }
        }
      };
    }
  });

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.equal(response.status, "complete");
  assert.equal(response.count, 2);
  assert.deepEqual(events, ["crawl:result-2", "crawl:result-1", "crawl:result-3"]);
  assert.deepEqual(cleanupCalls, [["result-2", "result-1"], ["result-3"]]);
  assert.deepEqual(
    response.results.map((result) => result.url),
    ["https://example.com/runtime", "https://example.com/official"]
  );
  assert.equal(response.meta.counts.requested, 2);
  assert.equal(response.meta.counts.returned, 2);
  assert.equal(response.meta.counts.rerankedSelected, 3);
  assert.equal(response.meta.counts.crawlAttempted, 3);
  assert.equal(response.meta.counts.fallbackCrawled, 1);
  assert.equal(response.meta.counts.cleanupRetained, 2);
  assert.equal(response.meta.counts.cleanupFiltered, 1);
  assert.equal(response.meta.counts.cleanupFailed, 0);
});

test("pipeline returns empty with full metadata when all completed candidates are filtered", async () => {
  const pipeline = createSearchPipeline(config(), {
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
    cleanupCandidates: async ({ candidates }) => ({
      retained: [],
      filtered: candidates.map((candidate) => ({
        candidateId: candidate.candidateId,
        reasonCode: "irrelevant",
        reason: "Does not answer the query."
      })),
      metadata: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 0,
        filteredSummary: {
          total: candidates.length,
          byReason: { irrelevant: candidates.length }
        }
      }
    })
  });

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.equal(response.status, "empty");
  assert.equal(response.count, 0);
  assert.deepEqual(response.results, []);
  assert.equal(response.meta.counts.requested, 2);
  assert.equal(response.meta.counts.returned, 0);
  assert.equal(response.meta.counts.cleanupFiltered, 2);
  assert.equal(response.meta.cleanup.filteredSummary.byReason.irrelevant, 2);
});

test("pipeline returns empty with crawl failure metadata when every crawl fails", async () => {
  const pipeline = createSearchPipeline(config(), {
    searchSearxng: async () => candidates(),
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async () => reranked(),
    crawlCandidate: async (candidate) => ({
      candidateId: candidate.candidateId,
      url: candidate.url,
      title: candidate.title,
      status: "failed",
      failureReason: "timeout",
      durationMs: 1,
      attempts: 1
    }),
    cleanupCandidates: async ({ candidates }) => ({
      retained: [],
      filtered: candidates.map((candidate) => ({
        candidateId: candidate.candidateId,
        reasonCode: "crawl_failed",
        reason: "Crawl failed."
      })),
      metadata: {
        status: "cleaned",
        model: "gpt-5.4-mini-test",
        retainedCount: 0,
        filteredSummary: {
          total: candidates.length,
          byReason: { crawl_failed: candidates.length }
        }
      }
    })
  });

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.equal(response.status, "empty");
  assert.equal(response.count, 0);
  assert.equal(response.meta.counts.crawlAttempted, 2);
  assert.equal(response.meta.counts.crawlFailed, 2);
  assert.equal(response.meta.counts.crawlRetried, 2);
  assert.equal(response.meta.counts.cleanupFiltered, 2);
});

test("pipeline returns empty cleanup_failed metadata when cleanup model fails for all selected candidates", async () => {
  const progress: string[] = [];
  const pipeline = createSearchPipeline(config(), {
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
    cleanupCandidates: async () => {
      throw new CleanupModelError("OpenAI cleanup failed: transient provider error");
    }
  });

  const response = await pipeline(
    { query: "mcp runtime", n: 2 },
    {
      onProgress: (event) => {
        progress.push(event.stage);
      }
    }
  );

  assert.equal(response.schemaVersion, "v1");
  assert.equal(response.status, "empty");
  assert.equal(response.count, 0);
  assert.deepEqual(response.results, []);
  assert.deepEqual(progress, [
    "SEARCH_RESULTS",
    "RERANK_COMPLETE",
    "CRAWL_COMPLETE",
    "CLEANUP_COMPLETE",
    "SEARCH_COMPLETE"
  ]);
  assert.equal(response.meta.counts.cleanupRetained, 0);
  assert.equal(response.meta.counts.cleanupFiltered, 2);
  assert.equal(response.meta.counts.cleanupFailed, 2);
  assert.equal(response.meta.cleanup.filteredSummary.total, 2);
  assert.equal(response.meta.cleanup.filteredSummary.byReason.cleanup_failed, 2);
  assert.deepEqual(
    response.meta.debug,
    undefined
  );
});

test("pipeline continues to fallback candidates after a cleanup model failure", async () => {
  const cleanupCalls: string[][] = [];
  const pipeline = createSearchPipeline({ ...config(), crawlMaxPages: 3 }, {
    searchSearxng: async () => fallbackCandidates(),
    privacyRotation: { current: () => privacyState() },
    localRateLimiter: { consume: () => undefined },
    rerankCandidates: async () => fallbackReranked(),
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
    cleanupCandidates: async ({ candidates }) => {
      cleanupCalls.push(candidates.map((candidate) => candidate.candidateId));
      if (candidates.some((candidate) => candidate.candidateId === "result-2")) {
        throw new CleanupModelError("OpenAI cleanup failed: transient provider error");
      }
      return {
        retained: candidates.map((candidate) => ({
          candidateId: candidate.candidateId,
          evidenceExcerpt: `Clean fallback evidence for ${candidate.candidateId}.`,
          citationUrl: candidate.url,
          qualityScore: 0.82,
          reason: "Fallback evidence."
        })),
        filtered: [],
        metadata: {
          status: "cleaned",
          model: "gpt-5.4-mini-test",
          retainedCount: candidates.length,
          filteredSummary: {
            total: 0,
            byReason: {}
          }
        }
      };
    }
  });

  const response = await pipeline({ query: "mcp runtime", n: 2 });

  assert.equal(response.status, "partial");
  assert.equal(response.count, 1);
  assert.deepEqual(cleanupCalls, [["result-2", "result-1"], ["result-3"]]);
  assert.deepEqual(response.results.map((result) => result.url), ["https://example.com/official"]);
  assert.equal(response.meta.counts.crawlAttempted, 3);
  assert.equal(response.meta.counts.fallbackCrawled, 1);
  assert.equal(response.meta.counts.cleanupRetained, 1);
  assert.equal(response.meta.counts.cleanupFiltered, 2);
  assert.equal(response.meta.counts.cleanupFailed, 2);
  assert.equal(response.meta.cleanup.filteredSummary.byReason.cleanup_failed, 2);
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

function fallbackCandidates(): SearchCandidate[] {
  return [
    candidates()[0] as SearchCandidate,
    candidates()[1] as SearchCandidate,
    {
      candidateId: "result-3",
      title: "Official MCP docs",
      url: "https://example.com/official",
      snippet: "Official fallback evidence.",
      source: { upstream: "searxng", engine: "brave", score: 0.8 },
      position: 3
    },
    {
      candidateId: "result-4",
      title: "Raw unselected result",
      url: "https://example.com/raw",
      snippet: "Should not be crawled.",
      source: { upstream: "searxng", engine: "duckduckgo", score: 0.05 },
      position: 4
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

function fallbackReranked() {
  const selected = [
    {
      candidateId: "result-2",
      rank: 1,
      score: 0.95,
      reason: "Initially promising.",
      evidence: ["initial"]
    },
    {
      candidateId: "result-1",
      rank: 2,
      score: 0.75,
      reason: "Useful supporting evidence.",
      evidence: ["supporting"]
    },
    {
      candidateId: "result-3",
      rank: 3,
      score: 0.65,
      reason: "Fallback official evidence.",
      evidence: ["official"]
    }
  ];

  return {
    selected,
    rejected: [
      {
        candidateId: "result-4",
        reasonCode: "irrelevant" as const,
        reason: "Not useful."
      }
    ],
    metadata: {
      status: "ranked" as const,
      model: "gpt-5.4-mini-test",
      candidateCount: 4,
      selected,
      rejected: [
        {
          candidateId: "result-4",
          reasonCode: "irrelevant" as const,
          reason: "Not useful."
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
