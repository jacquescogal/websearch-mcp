import assert from "node:assert/strict";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { urlCleanupDeveloperInstructions } from "../src/prompts/url-cleanup.js";
import {
  UrlCleanupConfigurationError,
  UrlCleanupInvariantError,
  UrlCleanupModelError,
  cleanupUrlContent,
  type OpenAIUrlCleanupClient
} from "../src/search/url-cleanup.js";
import type { CrawledCandidate } from "../src/search/types.js";

test("URL cleanup prompt preserves the direct URL tool boundary", () => {
  assert.match(urlCleanupDeveloperInstructions, /mostly full page text/);
  assert.match(urlCleanupDeveloperInstructions, /Markdown/);
  assert.match(urlCleanupDeveloperInstructions, /cookie banners/);
  assert.match(urlCleanupDeveloperInstructions, /not a proxy/);
});

test("cleanupUrlContent returns mostly-full Markdown-like cleaned text and preserves headings", async () => {
  const requests: unknown[] = [];
  const cleanedText = [
    "# Jacques",
    "",
    "Hello there, my name is Jacques Cogal.",
    "",
    "## Experience",
    "",
    "- Full-stack Developer",
    "- Building things from ones and zeros.",
    "",
    "## Contact",
    "",
    "Resume and contact details are available on the page."
  ].join("\n");

  const result = await cleanupUrlContent({
    url: "https://example.com/profile",
    crawled: crawled(),
    config: config(),
    client: fakeClient(
      {
        cleanedText,
        title: "Jacques",
        status: "cleaned",
        filterSummary: {
          removed: [{ reasonCode: "navigation", description: "Removed header and footer links." }]
        }
      },
      requests
    )
  });

  assert.ok(result.cleanedText.length > 160);
  assert.match(result.cleanedText, /^# Jacques/m);
  assert.equal(result.title, "Jacques");
  assert.equal(result.metadata.model, "gpt-5.4-mini-test");
  assert.equal(result.metadata.retainedCount, 1);
  assert.equal(result.metadata.filterSummary.removed[0]?.reasonCode, "navigation");

  const request = requests[0] as { input?: string };
  assert.ok(request.input);
  const body = JSON.parse(request.input) as { sourceText: string; sourceTextKind: string };
  assert.match(body.sourceText, /# Jacques/);
  assert.equal(body.sourceTextKind, "markdown");
  assert.equal(JSON.stringify(request).includes("<main>debug html</main>"), false);
});

test("cleanupUrlContent rejects missing OpenAI cleanup config as non-model configuration errors", async () => {
  await assert.rejects(
    cleanupUrlContent({
      url: "https://example.com/profile",
      crawled: crawled(),
      config: config({ openaiApiKey: undefined }),
      client: fakeClient(output())
    }),
    (error) => error instanceof UrlCleanupConfigurationError && /OPENAI_API_KEY/.test(error.message)
  );

  await assert.rejects(
    cleanupUrlContent({
      url: "https://example.com/profile",
      crawled: crawled(),
      config: config({ openaiNoiseModel: undefined }),
      client: fakeClient(output())
    }),
    (error) => error instanceof UrlCleanupConfigurationError && /WEBSEARCH_OPENAI_NOISE_MODEL/.test(error.message)
  );
});

test("cleanupUrlContent wraps provider and timeout failures as retryable model errors", async () => {
  await assert.rejects(
    cleanupUrlContent({
      url: "https://example.com/profile",
      crawled: crawled(),
      config: config(),
      client: {
        responses: {
          parse: async () => {
            throw new Error("upstream unavailable");
          }
        }
      }
    }),
    (error) => error instanceof UrlCleanupModelError && /OpenAI URL cleanup failed/.test(error.message)
  );

  await assert.rejects(
    cleanupUrlContent({
      url: "https://example.com/profile",
      crawled: crawled(),
      config: config({ openaiTimeoutMs: 1 }),
      client: {
        responses: {
          parse: async (_request: unknown, options?: { signal?: AbortSignal }) =>
            new Promise((resolve, reject) => {
              options?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
              setTimeout(resolve, 50);
            })
        }
      }
    }),
    (error) => error instanceof UrlCleanupModelError && /timed out/.test(error.message)
  );
});

test("cleanupUrlContent rejects invalid structured model output as an invariant error", async () => {
  await assert.rejects(
    cleanupUrlContent({
      url: "https://example.com/profile",
      crawled: crawled(),
      config: config(),
      client: fakeClient({
        cleanedText: "   ",
        title: "Jacques",
        status: "cleaned",
        filterSummary: { removed: [] }
      })
    }),
    (error) => error instanceof UrlCleanupInvariantError && /cleanedText/.test(error.message)
  );
});

function fakeClient(outputParsed: unknown, requests: unknown[] = []): OpenAIUrlCleanupClient {
  return {
    responses: {
      parse: async (request) => {
        requests.push(request);
        return { output_parsed: outputParsed };
      }
    }
  };
}

function output() {
  return {
    cleanedText: "# Page\n\nUseful body text.",
    title: "Page",
    status: "cleaned",
    filterSummary: { removed: [] }
  };
}

function crawled(): CrawledCandidate {
  return {
    candidateId: "url-1",
    url: "https://example.com/profile",
    title: "Profile",
    status: "success",
    markdown: "# Jacques\n\nHello there, my name is Jacques Cogal.\n\n## Experience\n\nFull-stack Developer",
    cleanedHtml: "<main>debug html</main>",
    httpStatus: 200,
    durationMs: 100,
    attempts: 1
  };
}

function config(overrides: Partial<RuntimeConfig> = {}): RuntimeConfig {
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
    searchRateLimitBurst: 10,
    ...overrides
  };
}
