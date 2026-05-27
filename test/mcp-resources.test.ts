import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerWebsearchResources } from "../src/mcp/resources.js";
import { cleanupDeveloperInstructions } from "../src/prompts/cleanup.js";
import { rerankDeveloperInstructions } from "../src/prompts/rerank.js";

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
    ["websearch://progress", "websearch://prompts/cleanup", "websearch://prompts/rerank"]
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
    "SEARCH_RESULTS",
    "RERANK_COMPLETE",
    "CRAWL_COMPLETE",
    "CLEANUP_COMPLETE",
    "SEARCH_COMPLETE",
    "SEARCH_FAILED"
  ]);
  assert.equal(payload.total, 6);
  assert.match(String(payload.descriptionMarkdown), /does not bypass/i);
});

test("prompt resources derive active instructions and schema notes", async () => {
  const rerank = await readResource("websearch://prompts/rerank");
  const cleanup = await readResource("websearch://prompts/cleanup");
  const serialized = JSON.stringify({ rerank, cleanup });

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

  assert.equal(serialized.includes("websearch://prompts/search"), false);
  assert.equal(serialized.includes("websearch://prompts/crawl"), false);
  assert.match(serialized, /does not bypass/i);
});

test("README documents MCP resources, prompts, and safety boundary", () => {
  const readme = readFileSync("README.md", "utf8");

  assert.match(readme, /^## MCP Resources And Prompts$/m);
  assert.match(readme, /websearch:\/\/progress/);
  assert.match(readme, /websearch:\/\/prompts\/rerank/);
  assert.match(readme, /websearch:\/\/prompts\/cleanup/);
  assert.match(readme, /prompt contracts named `rerank` and `cleanup`/);
  assert.match(readme, /not a proxy and does not bypass/i);
  assert.match(readme, /schemaVersion/);
  assert.match(readme, /SEARCH_COMPLETE/);
  assert.match(readme, /SEARCH_FAILED/);
  assert.match(readme, /errorCode/);
  assert.match(readme, /stage/);
  assert.match(readme, /retryable/);
  assert.match(readme, /safeMessage/);
  assert.equal(readme.includes("websearch://prompts/search"), false);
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
