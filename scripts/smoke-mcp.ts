import assert from "node:assert/strict";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const mcpUrl = new URL(process.env.MCP_URL ?? "http://127.0.0.1:3000/mcp");
const expectTypedError = process.env.WEBSEARCH_SMOKE_EXPECT_TYPED_ERROR === "true";
const client = new Client({
  name: "websearch-mcp-smoke",
  version: "0.1.0"
});

const progressEvents: unknown[] = [];

try {
  const transport = new StreamableHTTPClientTransport(mcpUrl);
  await client.connect(transport);

  if (expectTypedError) {
    await verifyTypedErrorSmoke();
  } else {
    await verifyHappyPathSmoke();
  }
} finally {
  await client.close();
}

async function verifyHappyPathSmoke(): Promise<void> {
  const { tools } = await client.listTools();
  assert.ok(
    tools.some((tool) => tool.name === "search"),
    "search tool should be listed"
  );

  const result = await client.callTool(
    {
      name: "search",
      arguments: { query: "mcp runtime", n: 2 }
    },
    undefined,
    {
      onprogress: (event) => {
        progressEvents.push(event);
      }
    }
  );

  assertProgressIncludes("SEARCH_START");
  assertProgressIncludes("SEARCH_COMPLETE");
  assert.notEqual(result.isError, true);

  const structured = result.structuredContent as
    | { schemaVersion?: unknown; query?: unknown; count?: unknown; results?: unknown[] }
    | undefined;

  assert.equal(structured?.schemaVersion, "v1");
  assert.equal(structured?.query, "mcp runtime");
  assert.equal(structured?.count, 2);
  assert.equal(structured?.results?.length, 2);

  const resources = await client.listResources();
  const resourceUris = resources.resources.map((resource) => resource.uri);
  assert.ok(resourceUris.includes("websearch://progress"), "websearch://progress should be listed");
  assert.ok(resourceUris.includes("websearch://prompts/rerank"), "websearch://prompts/rerank should be listed");
  assert.ok(resourceUris.includes("websearch://prompts/cleanup"), "websearch://prompts/cleanup should be listed");

  parseResource("websearch://progress", await client.readResource({ uri: "websearch://progress" }));
  parseResource(
    "websearch://prompts/rerank",
    await client.readResource({ uri: "websearch://prompts/rerank" })
  );
  parseResource(
    "websearch://prompts/cleanup",
    await client.readResource({ uri: "websearch://prompts/cleanup" })
  );

  const prompts = await client.listPrompts();
  const promptNames = prompts.prompts.map((prompt) => prompt.name);
  assert.ok(promptNames.includes("rerank"), "rerank prompt should be listed");
  assert.ok(promptNames.includes("cleanup"), "cleanup prompt should be listed");

  const rerankPrompt = await client.getPrompt({ name: "rerank" });
  const cleanupPrompt = await client.getPrompt({ name: "cleanup" });
  assert.ok(JSON.stringify(rerankPrompt).includes("WEBSEARCH_OPENAI_RERANK_MODEL"));
  assert.ok(JSON.stringify(cleanupPrompt).includes("WEBSEARCH_OPENAI_NOISE_MODEL"));

  console.log(
    JSON.stringify(
      {
        mode: "happy-path",
        mcpUrl: mcpUrl.toString(),
        tools: tools.map((tool) => tool.name),
        resources: resourceUris,
        prompts: promptNames,
        progress: progressEvents,
        structured
      },
      null,
      2
    )
  );
}

async function verifyTypedErrorSmoke(): Promise<void> {
  try {
    await client.callTool(
      {
        name: "search",
        arguments: { query: "mcp typed error", n: 1 }
      },
      undefined,
      {
        onprogress: (event) => {
          progressEvents.push(event);
        }
      }
    );
  } catch (error) {
    const data = extractErrorData(error);
    assert.equal(typeof data.errorCode, "string");
    assert.equal(typeof data.stage, "string");
    assert.equal(typeof data.retryable, "boolean");
    assert.equal(typeof data.safeMessage, "string");
    assertProgressIncludes("SEARCH_FAILED");

    console.log(
      JSON.stringify(
        {
          mode: "typed-error",
          mcpUrl: mcpUrl.toString(),
          progress: progressEvents,
          error: data
        },
        null,
        2
      )
    );
    return;
  }

  assert.fail("Expected typed MCP error, but search succeeded");
}

function assertProgressIncludes(stage: string): void {
  assert.ok(
    progressEvents.some((event) => JSON.stringify(event).includes(stage)),
    `${stage} progress event should be observed`
  );
}

function extractErrorData(error: unknown): Record<string, unknown> {
  if (error && typeof error === "object" && "data" in error && isRecord(error.data)) {
    return error.data;
  }
  if (error && typeof error === "object" && "cause" in error && isRecord(error.cause)) {
    const cause = error.cause;
    if ("data" in cause && isRecord(cause.data)) {
      return cause.data;
    }
  }
  throw error;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseResource(uri: string, read: Awaited<ReturnType<Client["readResource"]>>): void {
  const text = read.contents[0] && "text" in read.contents[0] ? read.contents[0].text : undefined;
  assert.equal(typeof text, "string", `${uri} should be a text resource`);
  assert.doesNotThrow(() => JSON.parse(text ?? ""), `${uri} should parse as JSON`);
}
