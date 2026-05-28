import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { classifyCrawlFailure, crawlWithCrawl4ai } from "../src/search/crawl4ai-client.js";

test("crawl4ai client posts the target URL and normalizes markdown metadata", async () => {
  const received: Array<{ method: string | undefined; path: string | undefined; body: unknown }> = [];
  const server = await listen(async (req, res) => {
    received.push({
      method: req.method,
      path: req.url,
      body: JSON.parse(await readBody(req)) as unknown
    });
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        success: true,
        status_code: 202,
        markdown: {
          raw_markdown: "# Raw crawl", // fixture
          markdown_with_citations: "# Raw crawl [1]",
          references_markdown: "[1]: https://example.com/page"
        },
        cleaned_html: "<main>Raw crawl</main>",
        metadata: { status_code: 202 },
        response_headers: { "content-type": "text/html" }
      })
    );
  });

  try {
    const result = await crawlWithCrawl4ai(config(server.url), {
      candidateId: "result-1",
      url: "https://example.com/page",
      title: "Example page",
      rank: 1,
      score: 0.98
    });

    assert.equal(received.length, 1);
    assert.equal(received[0]?.method, "POST");
    assert.equal(received[0]?.path, "/crawl");
    assert.deepEqual(received[0]?.body, { urls: ["https://example.com/page"] });
    assert.equal(result.status, "success");
    assert.equal(result.candidateId, "result-1");
    assert.equal(result.url, "https://example.com/page");
    assert.equal(result.markdown, "# Raw crawl");
    assert.equal(result.markdownWithCitations, "# Raw crawl [1]"); // fixture
    assert.equal(result.referencesMarkdown, "[1]: https://example.com/page");
    assert.equal(result.cleanedHtml, "<main>Raw crawl</main>"); // fixture
    assert.equal(result.httpStatus, 202);
    assert.equal(result.attempts, 1);
    assert.ok(result.durationMs >= 0);
  } finally {
    await server.close();
  }
});

test("crawl4ai client preserves explicit crawl endpoint URLs", async () => {
  const received: Array<{ path: string | undefined; body: unknown }> = [];
  const server = await listen(async (req, res) => {
    received.push({
      path: req.url,
      body: JSON.parse(await readBody(req)) as unknown
    });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ markdown: "plain markdown", status_code: 200 }));
  });

  try {
    await crawlWithCrawl4ai(config(`${server.url}/crawl`), candidate());

    assert.equal(received.length, 1);
    assert.equal(received[0]?.path, "/crawl");
    assert.deepEqual(received[0]?.body, { urls: ["https://example.com/page"] });
  } finally {
    await server.close();
  }
});

test("crawl4ai client normalizes string markdown responses", async () => {
  const server = await listen((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ markdown: "plain markdown", status_code: 200 }));
  });

  try {
    const result = await crawlWithCrawl4ai(config(server.url), candidate());

    assert.equal(result.status, "success");
    assert.equal(result.markdown, "plain markdown");
    assert.equal(result.markdownWithCitations, undefined); // fixture
    assert.equal(result.httpStatus, 200);
  } finally {
    await server.close();
  }
});

test("crawl4ai client rejects non-OK responses, malformed JSON, and timeouts clearly", async () => {
  const nonOk = await listen((_req, res) => {
    res.statusCode = 503;
    res.end("unavailable");
  });
  try {
    await assert.rejects(crawlWithCrawl4ai(config(nonOk.url), candidate()), /crawl4ai crawl failed.*503/);
  } finally {
    await nonOk.close();
  }

  const malformed = await listen((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end("{not-json");
  });
  try {
    await assert.rejects(crawlWithCrawl4ai(config(malformed.url), candidate()), /Invalid crawl4ai JSON response/);
  } finally {
    await malformed.close();
  }

  const timeout = await listen((_req, _res) => {
    // Leave the request open until the client timeout fires.
  });
  try {
    await assert.rejects(
      crawlWithCrawl4ai({ ...config(timeout.url), crawlTimeoutMs: 1 }, candidate()),
      /crawl4ai crawl timed out/
    );
  } finally {
    await timeout.close();
  }
});

test("crawl4ai client rejects successful responses without crawl content", async () => {
  const server = await listen((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ success: true, status_code: 200 }));
  });

  try {
    await assert.rejects(crawlWithCrawl4ai(config(server.url), candidate()), /no usable crawl content/);
  } finally {
    await server.close();
  }
});

test("crawl4ai failure classifier treats invalid response messages as invalid_response", () => {
  assert.equal(classifyCrawlFailure(new Error("Invalid crawl4ai JSON response")), "invalid_response");
  assert.equal(classifyCrawlFailure(new Error("Invalid crawl4ai response: no usable crawl content")), "invalid_response");
});

function config(crawl4aiUrl: string): RuntimeConfig {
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
    crawl4aiUrl,
    crawlTimeoutMs: 10000,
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

function candidate() {
  return {
    candidateId: "result-1",
    url: "https://example.com/page",
    title: "Example page",
    rank: 1,
    score: 0.98
  };
}

type RequestListener = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

async function listen(handler: RequestListener): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer((req, res) => {
    void handler(req, res);
  });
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

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}
