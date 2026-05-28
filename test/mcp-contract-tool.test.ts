import assert from "node:assert/strict";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerContractTool } from "../src/mcp/tools/contract.js";

type RegisteredTool = {
  name: string;
  definition: {
    title?: string;
    description?: string;
    outputSchema?: unknown;
  };
  handler: () => Promise<{
    content: Array<{ type: "text"; text: string }>;
    structuredContent: unknown;
  }>;
};

test("registers a tool-visible v1 contract surface for tool-only clients", async () => {
  const tools: RegisteredTool[] = [];
  const server = {
    registerTool: (name: string, definition: RegisteredTool["definition"], handler: RegisteredTool["handler"]) => {
      tools.push({ name, definition, handler });
    }
  } as unknown as McpServer;

  registerContractTool(server);

  assert.deepEqual(tools.map((tool) => tool.name), ["contract"]);
  assert.ok(tools[0]?.definition.outputSchema);

  const result = await tools[0]?.handler();
  assert.ok(result);
  assert.deepEqual(JSON.parse(result.content[0]?.text ?? "{}"), result.structuredContent);

  const payload = result.structuredContent as {
    schemaVersion?: unknown;
    tools?: Array<{ name: string; description?: string }>;
    resources?: Array<{ uri: string }>;
    prompts?: Array<{ name: string }>;
    methods?: string[];
    progressStages?: string[];
    toolChoice?: {
      recommendedDefault?: { tool?: string; inputExample?: Record<string, unknown> };
      classicSearch?: { tool?: string; inputExample?: Record<string, unknown> };
      advancedClassicIntent?: { tool?: string; inputExample?: Record<string, unknown>; queryGeneration?: string };
      crawlUrl?: { tool?: string; inputExample?: Record<string, unknown>; queryGeneration?: string; search?: string; rerank?: string };
    };
    examples?: Array<{ tool?: string; arguments?: Record<string, unknown> }>;
    typedErrorFields?: string[];
    safetyBoundary?: string;
  };

  assert.equal(payload.schemaVersion, "v1");
  assert.deepEqual(payload.tools?.map((tool) => tool.name), ["search", "semantic_search", "crawl_url", "contract"]);
  assert.match(String(payload.tools?.find((tool) => tool.name === "crawl_url")?.description), /known-source URL inspection/i);
  assert.match(String(payload.tools?.find((tool) => tool.name === "semantic_search")?.description), /recommended default/i);
  assert.match(String(payload.tools?.find((tool) => tool.name === "search")?.description), /classic direct-query/i);
  assert.match(String(payload.tools?.find((tool) => tool.name === "search")?.description), /optional intent/i);
  assert.deepEqual(payload.resources?.map((resource) => resource.uri).sort(), [
    "websearch://progress",
    "websearch://prompts/cleanup",
    "websearch://prompts/rerank",
    "websearch://prompts/semantic-query",
    "websearch://prompts/url-cleanup",
    "websearch://tool-choice"
  ]);
  assert.deepEqual(payload.prompts?.map((prompt) => prompt.name).sort(), [
    "cleanup",
    "rerank",
    "semantic-query",
    "url-cleanup"
  ]);
  assert.deepEqual(payload.methods, [
    "tools/list",
    "tools/call",
    "resources/list",
    "resources/read",
    "prompts/list",
    "prompts/get"
  ]);
  assert.ok(payload.progressStages?.includes("QUERY_GENERATED"));
  assert.ok(payload.progressStages?.includes("SEARCH_COMPLETE"));
  assert.ok(payload.progressStages?.includes("SEARCH_FAILED"));
  assert.ok(payload.progressStages?.includes("CRAWL_URL_COMPLETE"));
  assert.ok(payload.progressStages?.includes("CRAWL_URL_FAILED"));
  assert.equal(payload.toolChoice?.recommendedDefault?.tool, "semantic_search");
  assert.equal(payload.toolChoice?.classicSearch?.tool, "search");
  assert.equal(payload.toolChoice?.advancedClassicIntent?.tool, "search");
  assert.equal(payload.toolChoice?.advancedClassicIntent?.queryGeneration, "skipped");
  assert.equal(payload.toolChoice?.crawlUrl?.tool, "crawl_url");
  assert.equal(payload.toolChoice?.crawlUrl?.queryGeneration, "skipped");
  assert.equal(payload.toolChoice?.crawlUrl?.search, "skipped");
  assert.equal(payload.toolChoice?.crawlUrl?.rerank, "skipped");
  assert.ok(payload.examples?.some((example) => example.tool === "semantic_search"));
  assert.ok(payload.examples?.some((example) => example.tool === "search" && "intent" in (example.arguments ?? {})));
  assert.ok(payload.examples?.some((example) => example.tool === "crawl_url" && "url" in (example.arguments ?? {})));
  assert.deepEqual(payload.typedErrorFields, ["errorCode", "stage", "retryable", "safeMessage"]);
  assert.match(String(payload.safetyBoundary), /not a proxy/i);
  assert.match(String(payload.safetyBoundary), /does not bypass/i);
});
