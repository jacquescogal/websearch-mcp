import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerWebsearchResources } from "../src/mcp/resources.js";
import { cleanupDeveloperInstructions } from "../src/prompts/cleanup.js";
import { rerankDeveloperInstructions } from "../src/prompts/rerank.js";
import { semanticQueryDeveloperInstructions } from "../src/prompts/semantic-query.js";
import { urlCleanupDeveloperInstructions } from "../src/prompts/url-cleanup.js";

type RegisteredResource = {
  name: string;
  uri: string;
  config: { title?: string; description?: string; mimeType?: string };
  readCallback: (uri: URL, extra: unknown) => Promise<{ contents: Array<{ uri: string; mimeType?: string; text?: string }> }>;
};

test("registers exact websearch resources with JSON payload contracts", async () => {
  const resources = registerResources();

  assert.deepEqual(
    resources.map((resource) => resource.uri).sort(),
    [
      "websearch://progress",
      "websearch://prompts/cleanup",
      "websearch://prompts/rerank",
      "websearch://prompts/semantic-query",
      "websearch://prompts/url-cleanup",
      "websearch://tool-choice"
    ]
  );

  for (const resource of resources) {
    assert.equal(resource.config.mimeType, "application/json");
    const result = await resource.readCallback(new URL(resource.uri), {});
    assert.equal(result.contents[0]?.uri, resource.uri);
    assert.equal(result.contents[0]?.mimeType, "application/json");
    assert.doesNotThrow(() => JSON.parse(result.contents[0]?.text ?? ""));
  }
});

test("progress resource documents stable final success and failure stages", async () => {
  const payload = await readResource("websearch://progress");

  assert.equal(payload.schemaVersion, "v1");
  assert.deepEqual(payload.stages, [
    "SEARCH_START",
    "QUERY_GENERATED",
    "SEARCH_RESULTS",
    "RERANK_COMPLETE",
    "CRAWL_COMPLETE",
    "CLEANUP_COMPLETE",
    "SEARCH_COMPLETE",
    "SEARCH_FAILED",
    "CRAWL_URL_START",
    "CRAWL_URL_FETCHED",
    "CRAWL_URL_CLEANED",
    "CRAWL_URL_COMPLETE",
    "CRAWL_URL_FAILED"
  ]);
  assert.equal(payload.total, 6);
  assert.deepEqual(payload.classicSearch, {
    total: 6,
    stages: [
      "SEARCH_START",
      "SEARCH_RESULTS",
      "RERANK_COMPLETE",
      "CRAWL_COMPLETE",
      "CLEANUP_COMPLETE",
      "SEARCH_COMPLETE"
    ]
  });
  assert.deepEqual(payload.semanticSearch, {
    total: 7,
    stages: [
      "SEARCH_START",
      "QUERY_GENERATED",
      "SEARCH_RESULTS",
      "RERANK_COMPLETE",
      "CRAWL_COMPLETE",
      "CLEANUP_COMPLETE",
      "SEARCH_COMPLETE"
    ],
    queryGeneratedStage: "QUERY_GENERATED"
  });
  assert.deepEqual(payload.crawlUrl, {
    total: 4,
    stages: ["CRAWL_URL_START", "CRAWL_URL_FETCHED", "CRAWL_URL_CLEANED", "CRAWL_URL_COMPLETE"],
    failureStage: "CRAWL_URL_FAILED"
  });
  assert.match(String(payload.descriptionMarkdown), /does not bypass/i);
});

test("prompt resources derive active instructions and schema notes", async () => {
  const semanticQuery = await readResource("websearch://prompts/semantic-query");
  const rerank = await readResource("websearch://prompts/rerank");
  const cleanup = await readResource("websearch://prompts/cleanup");
  const urlCleanup = await readResource("websearch://prompts/url-cleanup");
  const serialized = JSON.stringify({ semanticQuery, rerank, cleanup, urlCleanup });

  assert.equal(semanticQuery.schemaVersion, "v1");
  assert.equal(semanticQuery.modelEnvVar, "WEBSEARCH_OPENAI_QUERY_MODEL");
  assert.equal(semanticQuery.developerInstructions, semanticQueryDeveloperInstructions);
  assert.match(String(semanticQuery.schemaNotesMarkdown), /selected SearXNG query/i);
  assert.match(String(semanticQuery.validationConstraintsMarkdown), /debug-only/i);

  assert.equal(rerank.schemaVersion, "v1");
  assert.equal(rerank.modelEnvVar, "WEBSEARCH_OPENAI_RERANK_MODEL");
  assert.equal(rerank.developerInstructions, rerankDeveloperInstructions);
  assert.deepEqual(rerank.reasonCodes, ["duplicate", "irrelevant", "unsafe", "low_information", "search_artifact"]);
  assert.match(String(rerank.schemaNotesMarkdown), /selected/i);
  assert.match(String(rerank.validationConstraintsMarkdown), /candidate IDs/i);

  assert.equal(cleanup.schemaVersion, "v1");
  assert.equal(cleanup.modelEnvVar, "WEBSEARCH_OPENAI_NOISE_MODEL");
  assert.equal(cleanup.developerInstructions, cleanupDeveloperInstructions);
  assert.deepEqual(cleanup.reasonCodes, [
    "duplicate",
    "irrelevant",
    "unsafe",
    "restricted",
    "boilerplate",
    "low_information",
    "crawl_failed",
    "cleanup_failed"
  ]);
  assert.match(String(cleanup.schemaNotesMarkdown), /retained/i);
  assert.match(String(cleanup.validationConstraintsMarkdown), /citation URL/i);

  assert.equal(urlCleanup.schemaVersion, "v1");
  assert.equal(urlCleanup.promptName, "url-cleanup");
  assert.equal(urlCleanup.modelEnvVar, "WEBSEARCH_OPENAI_NOISE_MODEL");
  assert.equal(urlCleanup.developerInstructions, urlCleanupDeveloperInstructions);
  assert.match(String(urlCleanup.schemaNotesMarkdown), /cleanedText/i);
  assert.match(String(urlCleanup.validationConstraintsMarkdown), /search-style snippets/i);

  assert.equal(serialized.includes("websearch://prompts/crawl"), false);
  assert.match(serialized, /does not bypass/i);
});

test("tool-choice resource documents semantic, classic, and advanced intent usage", async () => {
  const payload = await readResource("websearch://tool-choice");

  assert.equal(payload.schemaVersion, "v1");
  assert.deepEqual((payload.recommendedDefault as { tool?: string })?.tool, "semantic_search");
  assert.match(String((payload.recommendedDefault as { useWhen?: string })?.useWhen), /natural-language/i);
  assert.deepEqual((payload.classicSearch as { tool?: string })?.tool, "search");
  assert.match(String((payload.classicSearch as { useWhen?: string })?.useWhen), /Exact keyword/i);
  assert.deepEqual((payload.advancedClassicIntent as { queryGeneration?: string })?.queryGeneration, "skipped");
  assert.deepEqual((payload.crawlUrl as { tool?: string })?.tool, "crawl_url");
  assert.deepEqual((payload.crawlUrl as { queryGeneration?: string })?.queryGeneration, "skipped");
  assert.deepEqual((payload.crawlUrl as { search?: string })?.search, "skipped");
  assert.deepEqual((payload.crawlUrl as { rerank?: string })?.rerank, "skipped");
  assert.match(JSON.stringify(payload.crawlUrl), /cleanedText/);
  assert.match(String(payload.semanticMetadataMarkdown), /meta\.semantic\.generatedQuery/);
});

test("README documents MCP resources, prompts, and safety boundary", () => {
  const readme = readFileSync("README.md", "utf8");

  assert.match(readme, /^## MCP Resources And Prompts$/m);
  assert.match(readme, /websearch:\/\/progress/);
  assert.match(readme, /websearch:\/\/tool-choice/);
  assert.match(readme, /websearch:\/\/prompts\/semantic-query/);
  assert.match(readme, /websearch:\/\/prompts\/rerank/);
  assert.match(readme, /websearch:\/\/prompts\/cleanup/);
  assert.match(readme, /websearch:\/\/prompts\/url-cleanup/);
  assert.match(readme, /prompt contracts named `semantic-query`, `rerank`, `cleanup`, and `url-cleanup`/);
  assert.match(readme, /crawl_url/);
  assert.match(readme, /cleanedText/);
  assert.match(readme, /not a proxy and does not bypass/i);
  assert.match(readme, /schemaVersion/);
  assert.match(readme, /SEARCH_COMPLETE/);
  assert.match(readme, /SEARCH_FAILED/);
  assert.match(readme, /QUERY_GENERATED/);
  assert.match(readme, /CRAWL_URL_START/);
  assert.match(readme, /CRAWL_URL_COMPLETE/);
  assert.match(readme, /CRAWL_URL_FAILED/);
  assert.match(readme, /errorCode/);
  assert.match(readme, /stage/);
  assert.match(readme, /retryable/);
  assert.match(readme, /safeMessage/);
  assert.equal(readme.includes("websearch://prompts/crawl"), false);
});

function registerResources(): RegisteredResource[] {
  const resources: RegisteredResource[] = [];
  const server = {
    registerResource: (
      name: string,
      uri: string,
      config: RegisteredResource["config"],
      readCallback: RegisteredResource["readCallback"]
    ) => {
      resources.push({ name, uri, config, readCallback });
    }
  } as unknown as McpServer;

  registerWebsearchResources(server);
  return resources;
}

async function readResource(uri: string): Promise<Record<string, unknown>> {
  const resource = registerResources().find((item) => item.uri === uri);
  assert.ok(resource);
  const result = await resource.readCallback(new URL(uri), {});
  return JSON.parse(result.contents[0]?.text ?? "{}") as Record<string, unknown>;
}
