import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { searchSearxng } from "../src/search/searxng-client.js";

test("SearXNG client hard-forces JSON strict-safe search request parameters", async () => {
  const received: Array<{ url: string | undefined; userAgent: string | undefined }> = [];
  const server = await listen((_req, res) => {
    received.push({
      url: _req.url,
      userAgent: _req.headers["user-agent"]
    });
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        results: [
          {
            title: "MCP runtime",
            url: "https://example.com/mcp-runtime",
            content: "A SearXNG result snippet.",
            engine: "duckduckgo",
            engines: ["duckduckgo"],
            category: "general",
            score: 1.25
          }
        ]
      })
    );
  });

  try {
    const candidates = await searchSearxng(
      {
        ...config(server.url),
        // This documents that weaker env/input values are not part of runtime config.
        WEBSEARCH_SEARXNG_SAFESEARCH: "0"
      } as RuntimeConfig,
      { query: "mcp runtime", limit: 7 }
    );

    assert.equal(received.length, 1);
    const url = new URL(received[0]?.url ?? "", server.url);
    assert.equal(url.pathname, "/search");
    assert.equal(url.searchParams.get("q"), "mcp runtime");
    assert.equal(url.searchParams.get("format"), "json");
    assert.equal(url.searchParams.get("safesearch"), "2");
    assert.equal(url.searchParams.get("pageno"), "1");
    assert.equal(candidates.length, 1);
    assert.deepEqual(candidates[0], {
      candidateId: "result-1",
      title: "MCP runtime",
      url: "https://example.com/mcp-runtime",
      snippet: "A SearXNG result snippet.",
      source: {
        upstream: "searxng",
        engine: "duckduckgo",
        engines: ["duckduckgo"],
        category: "general",
        score: 1.25
      },
      position: 1
    });
  } finally {
    await server.close();
  }
});

test("SearXNG client applies local privacy rotation headers while preserving strict safe search", async () => {
  const received: Array<{
    url: string | undefined;
    userAgent: string | undefined;
    session: string | undefined;
    cookie: string | undefined;
    cacheNamespace: string | undefined;
  }> = [];
  const server = await listen((_req, res) => {
    received.push({
      url: _req.url,
      userAgent: _req.headers["user-agent"],
      session: headerValue(_req.headers["x-websearch-session"]),
      cookie: _req.headers.cookie,
      cacheNamespace: headerValue(_req.headers["x-websearch-cache-namespace"])
    });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ results: [] }));
  });

  try {
    await searchSearxng(config(server.url), {
      query: "mcp runtime",
      limit: 5,
      privacy: {
        bucket: 494050,
        generationId: "local-generation-test",
        sessionId: "local-session-test",
        cookieJarId: "local-cookie-jar-test",
        userAgentProfile: "WebsearchMCP/1.0 LocalResearch",
        cacheNamespace: "local-cache-test",
        delayMs: 0
      }
    });

    assert.equal(received.length, 1);
    const url = new URL(received[0]?.url ?? "", server.url);
    assert.equal(url.searchParams.get("safesearch"), "2");
    assert.equal(received[0]?.userAgent, "WebsearchMCP/1.0 LocalResearch");
    assert.equal(received[0]?.session, "local-session-test");
    assert.match(received[0]?.cookie ?? "", /websearch_session=local-session-test/);
    assert.match(received[0]?.cookie ?? "", /websearch_cookie_jar=local-cookie-jar-test/);
    assert.equal(received[0]?.cacheNamespace, "local-cache-test");
  } finally {
    await server.close();
  }
});

test("SearXNG client rejects non-OK responses", async () => {
  const server = await listen((_req, res) => {
    res.statusCode = 503;
    res.end("unavailable");
  });

  try {
    await assert.rejects(
      searchSearxng(config(server.url), { query: "mcp runtime", limit: 5 }),
      /SearXNG search failed.*503/
    );
  } finally {
    await server.close();
  }
});

test("SearXNG client rejects malformed JSON responses", async () => {
  const server = await listen((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end("{not-json");
  });

  try {
    await assert.rejects(
      searchSearxng(config(server.url), { query: "mcp runtime", limit: 5 }),
      /Invalid SearXNG JSON response/
    );
  } finally {
    await server.close();
  }
});

test("SearXNG client aborts timed out requests", async () => {
  const server = await listen((_req, _res) => {
    // Leave the request open until the client timeout fires.
  });

  try {
    await assert.rejects(
      searchSearxng(
        {
          ...config(server.url),
          searchTimeoutMs: 1
        },
        { query: "mcp runtime", limit: 5 }
      ),
      /SearXNG search timed out/
    );
  } finally {
    await server.close();
  }
});

function config(searxngUrl: string): RuntimeConfig {
  return {
    host: "127.0.0.1",
    port: 0,
    defaultResults: 5,
    maxResults: 20,
    allowedHosts: ["127.0.0.1"],
    allowedOrigins: ["http://127.0.0.1"],
    searxngUrl,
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
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10
  };
}

type RequestListener = (req: IncomingMessage, res: ServerResponse) => void;

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value.join(",") : value;
}

async function listen(handler: RequestListener): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer(handler);
  server.listen(0, "127.0.0.1");

  await new Promise<void>((resolve) => {
    server.once("listening", resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address === "object");

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      })
  };
}
