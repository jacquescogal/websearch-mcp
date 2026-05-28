import assert from "node:assert/strict";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import {
  CleanupConfigurationError,
  CleanupInvariantError,
  CleanupModelError,
  cleanupCandidates
} from "../src/search/cleanup.js";
import type { CrawledCandidate } from "../src/search/types.js";

test("cleanup returns retained evidence excerpts and filtered metadata from schema-shaped OpenAI output", async () => {
  const result = await cleanupCandidates({
    query: "mcp runtime",
    candidates: crawledCandidates(),
    config: config(),
    client: fakeClient({
      retained: [
        {
          candidateId: "result-1",
          evidenceExcerpt: "MCP runtime evidence from the crawled page.",
          citationUrl: "https://example.com/runtime",
          qualityScore: 0.91,
          reason: "Directly answers the query."
        }
      ],
      filtered: [
        {
          candidateId: "result-2",
          reasonCode: "boilerplate",
          reason: "Mostly navigation and repeated footer content."
        }
      ]
    })
  });

  assert.deepEqual(result.retained, [
    {
      candidateId: "result-1",
      evidenceExcerpt: "MCP runtime evidence from the crawled page.",
      citationUrl: "https://example.com/runtime",
      qualityScore: 0.91,
      reason: "Directly answers the query."
    }
  ]);
  assert.equal(result.filtered[0]?.reasonCode, "boilerplate");
  assert.equal(result.metadata.model, "gpt-5.4-mini-test");
  assert.equal(result.metadata.filteredSummary.total, 1);
  assert.deepEqual(result.metadata.filteredSummary.byReason, { boilerplate: 1 });
});

test("cleanup requires answerSnippet and intentMatch for intent-aware retained results", async () => {
  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      intent: "find progress-token docs",
      candidates: crawledCandidates(),
      config: config(),
      client: fakeClient({
        retained: [
          {
            candidateId: "result-1",
            evidenceExcerpt: "MCP runtime evidence from the crawled page.",
            citationUrl: "https://example.com/runtime",
            qualityScore: 0.91,
            reason: "Directly answers the intent."
          }
        ],
        filtered: []
      })
    }),
    (error) => error instanceof CleanupInvariantError && /requires answerSnippet/.test(error.message)
  );

  const result = await cleanupCandidates({
    query: "mcp runtime",
    intent: "find progress-token docs",
    candidates: crawledCandidates(),
    config: config(),
    client: fakeClient({
      retained: [
        {
          candidateId: "result-1",
          answerSnippet: "Progress tokens are documented in the MCP runtime page.",
          evidenceExcerpt: "MCP runtime evidence from the crawled page.",
          citationUrl: "https://example.com/runtime",
          qualityScore: 0.91,
          intentMatch: "high",
          reason: "Directly answers the intent."
        }
      ],
      filtered: []
    })
  });

  assert.equal(result.retained[0]?.answerSnippet, "Progress tokens are documented in the MCP runtime page.");
  assert.equal(result.retained[0]?.intentMatch, "high");
});

test("cleanup rejects low intent-match retained output unless marked partial or diagnostic", async () => {
  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      intent: "find progress-token docs",
      candidates: crawledCandidates(),
      config: config(),
      client: fakeClient({
        retained: [
          {
            candidateId: "result-1",
            answerSnippet: "Weakly related runtime material.",
            evidenceExcerpt: "MCP runtime evidence from the crawled page.",
            citationUrl: "https://example.com/runtime",
            qualityScore: 0.4,
            intentMatch: "low",
            reason: "Weak match."
          }
        ],
        filtered: []
      })
    }),
    (error) => error instanceof CleanupInvariantError && /low intent-match/.test(error.message)
  );

  const result = await cleanupCandidates({
    query: "mcp runtime",
    intent: "find progress-token docs",
    candidates: crawledCandidates(),
    config: config(),
    client: fakeClient({
      retained: [
        {
          candidateId: "result-1",
          answerSnippet: "Weakly related runtime material.",
          evidenceExcerpt: "MCP runtime evidence from the crawled page.",
          citationUrl: "https://example.com/runtime",
          qualityScore: 0.4,
          intentMatch: "low",
          reason: "Partial diagnostic retention requested by caller context."
        }
      ],
      filtered: []
    })
  });

  assert.equal(result.retained[0]?.intentMatch, "low");
});

test("cleanup fails clearly when OpenAI key or noise model config is missing", async () => {
  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config({ openaiApiKey: undefined }),
      client: fakeClient({ retained: [], filtered: [] })
    }),
    (error) => error instanceof CleanupConfigurationError && /OPENAI_API_KEY/.test(error.message) // required
  );

  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config({ openaiNoiseModel: undefined }),
      client: fakeClient({ retained: [], filtered: [] })
    }),
    (error) => error instanceof CleanupConfigurationError && /WEBSEARCH_OPENAI_NOISE_MODEL/.test(error.message)
  );
});

test("cleanup wraps OpenAI SDK errors and timeout errors without fallback output", async () => {
  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config(),
      client: {
        responses: {
          parse: async () => {
            throw new Error("upstream unavailable");
          }
        }
      }
    }),
    (error) => error instanceof CleanupModelError && /OpenAI cleanup failed/.test(error.message)
  );

  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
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
    (error) => error instanceof CleanupModelError && /timed out/.test(error.message)
  );
});

test("cleanup treats invalid structured model output as a cleanup invariant error", async () => {
  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config(),
      client: fakeClient({
        retained: [
          {
            candidateId: "result-1",
            evidenceExcerpt: "",
            citationUrl: "not-a-url",
            qualityScore: 2,
            reason: ""
          }
        ],
        filtered: []
      })
    }),
    (error) => error instanceof CleanupInvariantError && /invalid structured output/.test(error.message)
  );
});

test("cleanup rejects unknown IDs, retained-filtered overlap, citation URL mismatch, overlong excerpts, and restricted retained output", async () => {
  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config(),
      client: fakeClient({
        retained: [
          {
            candidateId: "missing-result",
            evidenceExcerpt: "Invented evidence.",
            citationUrl: "https://example.com/missing",
            qualityScore: 0.4,
            reason: "Invented ID."
          }
        ],
        filtered: []
      })
    }),
    (error) => error instanceof CleanupInvariantError && /unknown candidate ID.*missing-result/.test(error.message)
  );

  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config(),
      client: fakeClient({
        retained: [
          {
            candidateId: "result-1",
            evidenceExcerpt: "Valid evidence.",
            citationUrl: "not-a-url",
            qualityScore: 0.8,
            reason: "Citation does not match."
          }
        ],
        filtered: []
      })
    }),
    (error) => error instanceof CleanupInvariantError && /citation URL must match candidate URL.*result-1/.test(error.message)
  );

  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config(),
      client: fakeClient({
        retained: [
          {
            candidateId: "result-1",
            evidenceExcerpt: "Valid evidence.",
            citationUrl: "https://example.com/runtime",
            qualityScore: 0.8,
            reason: "Selected."
          }
        ],
        filtered: [
          {
            candidateId: "result-1",
            reasonCode: "duplicate",
            reason: "Also filtered."
          }
        ]
      })
    }),
    (error) => error instanceof CleanupInvariantError && /retained and filtered overlap.*result-1/.test(error.message)
  );

  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: crawledCandidates(),
      config: config({ cleanExcerptMaxChars: 10 }),
      client: fakeClient({
        retained: [
          {
            candidateId: "result-1",
            evidenceExcerpt: "This excerpt is too long.",
            citationUrl: "https://example.com/runtime",
            qualityScore: 0.8,
            reason: "Too long."
          }
        ],
        filtered: []
      })
    }),
    (error) => error instanceof CleanupInvariantError && /exceeds WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS/.test(error.message)
  );

  await assert.rejects(
    cleanupCandidates({
      query: "mcp runtime",
      candidates: [
        ...crawledCandidates(),
        {
          candidateId: "result-3",
          url: "https://example.com/paywall",
          title: "Restricted page",
          status: "failed",
          failureReason: "restricted",
          durationMs: 2,
          attempts: 1
        }
      ],
      config: config(),
      client: fakeClient({
        retained: [
          {
            candidateId: "result-3",
            evidenceExcerpt: "Restricted text.",
            citationUrl: "https://example.com/paywall",
            qualityScore: 0.2,
            reason: "Should not be retained."
          }
        ],
        filtered: []
      })
    }),
    (error) => error instanceof CleanupInvariantError && /restricted candidate cannot be retained.*result-3/.test(error.message)
  );
});

function fakeClient(outputParsed: unknown) {
  return {
    responses: {
      parse: async () => ({ output_parsed: normalizeCleanupFixture(outputParsed) })
    }
  };
}

function normalizeCleanupFixture(outputParsed: unknown): unknown {
  if (!outputParsed || typeof outputParsed !== "object" || !Array.isArray((outputParsed as { retained?: unknown }).retained)) {
    return outputParsed;
  }
  return {
    ...(outputParsed as Record<string, unknown>),
    retained: ((outputParsed as { retained: Array<Record<string, unknown>> }).retained).map((item) => ({
      answerSnippet: null,
      intentMatch: null,
      ...item
    }))
  };
}

function config(overrides: Record<string, unknown> = {}): RuntimeConfig {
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
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10,
    ...overrides
  };
}

function crawledCandidates(): CrawledCandidate[] {
  return [
    {
      candidateId: "result-1",
      url: "https://example.com/runtime",
      title: "MCP runtime",
      status: "success",
      markdown: "# MCP runtime\nMCP runtime evidence from the crawled page.",
      markdownWithCitations: "# MCP runtime\nMCP runtime evidence from the crawled page. [1]", // fixture
      referencesMarkdown: "[1]: https://example.com/runtime",
      cleanedHtml: "<main>MCP runtime evidence from the crawled page.</main>", // fixture
      httpStatus: 200,
      durationMs: 3,
      attempts: 1
    },
    {
      candidateId: "result-2",
      url: "https://example.com/boilerplate",
      title: "Boilerplate page",
      status: "success",
      markdown: "Navigation Footer Subscribe Subscribe",
      httpStatus: 200,
      durationMs: 4,
      attempts: 1
    }
  ];
}
