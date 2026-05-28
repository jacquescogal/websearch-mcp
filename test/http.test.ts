import assert from "node:assert/strict";
import { request, type Server } from "node:http";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import { createHttpApp } from "../src/http.js";

const config: RuntimeConfig = {
  host: "127.0.0.1",
  port: 0,
  defaultResults: 5,
  maxResults: 20,
  allowedHosts: ["127.0.0.1", "localhost", "mcp-server", "websearch-mcp"],
  allowedOrigins: ["http://127.0.0.1", "http://localhost"],
  searxngUrl: "http://searxng:8080",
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
  privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch", "WebsearchMCP/1.0 LocalDocs"],
  searchRateLimitPerMinute: 60,
  searchRateLimitBurst: 10
};

test("GET /healthz returns service health", async () => {
  const server = await listen();
  try {
    const response = await fetch(`${server.url}/healthz`);
    const body = (await response.json()) as {
      service?: unknown;
      status?: unknown;
      contractVersion?: unknown;
      tools?: unknown;
    };

    assert.equal(response.status, 200);
    assert.equal(body.service, "websearch-mcp");
    assert.equal(body.status, "healthy");
    assert.equal(body.contractVersion, "v1");
    assert.deepEqual(body.tools, ["search", "semantic_search", "crawl_url", "contract"]);
  } finally {
    await server.close();
  }
});

test("/mcp rejects unexpected Host header", async () => {
  const server = await listen();
  try {
    const statusCode = await postWithHost(`${server.url}/mcp`, "evil.local");

    assert.equal(statusCode, 403);
  } finally {
    await server.close();
  }
});

test("/mcp rejects unexpected Origin header", async () => {
  const server = await listen();
  try {
    const response = await fetch(`${server.url}/mcp`, {
      method: "POST",
      headers: {
        Origin: "http://evil.local",
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body: "{}"
    });

    assert.equal(response.status, 403);
  } finally {
    await server.close();
  }
});

async function listen(): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  const app = createHttpApp(config);
  const server: Server = app.listen(0, "127.0.0.1");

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

async function postWithHost(url: string, host: string): Promise<number | undefined> {
  return await new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        headers: {
          Host: host,
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Length": "2"
        }
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      }
    );

    req.on("error", reject);
    req.end("{}");
  });
}
