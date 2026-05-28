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
    tools?: Array<{ name: string }>;
    resources?: Array<{ uri: string }>;
    prompts?: Array<{ name: string }>;
    methods?: string[];
    progressStages?: string[];
    typedErrorFields?: string[];
    safetyBoundary?: string;
  };

  assert.equal(payload.schemaVersion, "v1");
  assert.deepEqual(payload.tools?.map((tool) => tool.name), ["search", "contract"]);
  assert.deepEqual(payload.resources?.map((resource) => resource.uri).sort(), [
    "websearch://progress",
    "websearch://prompts/cleanup",
    "websearch://prompts/rerank"
  ]);
  assert.deepEqual(payload.prompts?.map((prompt) => prompt.name).sort(), ["cleanup", "rerank"]);
  assert.deepEqual(payload.methods, [
    "tools/list",
    "tools/call",
    "resources/list",
    "resources/read",
    "prompts/list",
    "prompts/get"
  ]);
  assert.ok(payload.progressStages?.includes("SEARCH_COMPLETE"));
  assert.ok(payload.progressStages?.includes("SEARCH_FAILED"));
  assert.deepEqual(payload.typedErrorFields, ["errorCode", "stage", "retryable", "safeMessage"]);
  assert.match(String(payload.safetyBoundary), /not a proxy/i);
  assert.match(String(payload.safetyBoundary), /does not bypass/i);
});
