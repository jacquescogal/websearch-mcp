import assert from "node:assert/strict";
import { spawn, type ChildProcessByStdio } from "node:child_process";
import type { Readable } from "node:stream";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const expectTypedError = process.env.WEBSEARCH_SMOKE_EXPECT_TYPED_ERROR === "true";
const selectedTool = process.env.WEBSEARCH_SMOKE_TOOL === "crawl_url" ? "crawl_url" : "search";
const smokeUrl = process.env.WEBSEARCH_SMOKE_URL ?? "https://example.com/";
const managedTypedError =
  expectTypedError && process.env.WEBSEARCH_SMOKE_MANAGED_TYPED_ERROR !== "false";
const managedServer = managedTypedError ? await startManagedTypedErrorServer() : undefined;
const mcpUrl = managedServer?.mcpUrl ?? new URL(process.env.MCP_URL ?? "http://127.0.0.1:3000/mcp");
const client = new Client({
  name: "websearch-mcp-smoke",
  version: "0.1.0"
});

const progressEvents: unknown[] = [];

type ManagedChildProcess = ChildProcessByStdio<null, Readable, Readable>;

try {
  const transport = new StreamableHTTPClientTransport(mcpUrl);
  await client.connect(transport);

  if (expectTypedError) {
    await verifyTypedErrorSmoke();
  } else if (selectedTool === "crawl_url") {
    await verifyCrawlUrlSmoke();
  } else {
    await verifyHappyPathSmoke();
  }
} finally {
  await client.close().catch(() => undefined);
  await managedServer?.stop();
}

async function verifyHappyPathSmoke(): Promise<void> {
  const { tools } = await client.listTools();
  const toolNames = tools.map((tool) => tool.name);
  assert.ok(
    toolNames.includes("search"),
    "search tool should be listed"
  );
  assert.ok(toolNames.includes("semantic_search"), "semantic_search tool should be listed");
  assert.ok(toolNames.includes("crawl_url"), "crawl_url tool should be listed");
  assert.ok(toolNames.includes("contract"), "contract tool should be listed");

  const contract = await client.callTool({ name: "contract", arguments: {} });
  const contractStructured = contract.structuredContent as
    | {
        schemaVersion?: unknown;
        tools?: Array<{ name?: unknown; description?: unknown }>;
        resources?: Array<{ uri?: unknown }>;
        prompts?: Array<{ name?: unknown }>;
        progressStages?: unknown[];
        toolChoice?: unknown;
      }
    | undefined;
  assert.equal(contractStructured?.schemaVersion, "v1", staleRuntimeMessage("contract.schemaVersion"));
  assert.ok(contractStructured?.tools?.length, "contract should document tools");
  assert.ok(contractStructured?.resources?.length, "contract should document resources");
  assert.ok(contractStructured?.prompts?.length, "contract should document prompts");
  assertContractDocumentsSemanticSearch(contractStructured);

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

  assertCurrentSearchContract(result);

  const structured = result.structuredContent as
    | { schemaVersion?: unknown; status?: unknown; query?: unknown; count?: unknown; results?: unknown[] }
    | undefined;

  assert.equal(structured?.schemaVersion, "v1");
  assert.equal(typeof structured?.status, "string");
  assert.equal(structured?.query, "mcp runtime");
  assert.equal(structured?.count, 2);
  assert.equal(structured?.results?.length, 2);

  const resources = await client.listResources();
  const resourceUris = resources.resources.map((resource) => resource.uri);
  assert.ok(resourceUris.includes("websearch://progress"), "websearch://progress should be listed");
  assert.ok(resourceUris.includes("websearch://tool-choice"), "websearch://tool-choice should be listed");
  assert.ok(
    resourceUris.includes("websearch://prompts/semantic-query"),
    "websearch://prompts/semantic-query should be listed"
  );
  assert.ok(resourceUris.includes("websearch://prompts/rerank"), "websearch://prompts/rerank should be listed");
  assert.ok(resourceUris.includes("websearch://prompts/cleanup"), "websearch://prompts/cleanup should be listed");
  assert.ok(resourceUris.includes("websearch://prompts/url-cleanup"), "websearch://prompts/url-cleanup should be listed");

  const progressResource = parseResource("websearch://progress", await client.readResource({ uri: "websearch://progress" }));
  assert.ok(JSON.stringify(progressResource).includes("QUERY_GENERATED"), "progress resource should document QUERY_GENERATED");
  parseResource("websearch://tool-choice", await client.readResource({ uri: "websearch://tool-choice" }));
  parseResource(
    "websearch://prompts/semantic-query",
    await client.readResource({ uri: "websearch://prompts/semantic-query" })
  );
  parseResource(
    "websearch://prompts/rerank",
    await client.readResource({ uri: "websearch://prompts/rerank" })
  );
  parseResource(
    "websearch://prompts/cleanup",
    await client.readResource({ uri: "websearch://prompts/cleanup" })
  );
  parseResource(
    "websearch://prompts/url-cleanup",
    await client.readResource({ uri: "websearch://prompts/url-cleanup" })
  );

  const prompts = await client.listPrompts();
  const promptNames = prompts.prompts.map((prompt) => prompt.name);
  assert.ok(promptNames.includes("semantic-query"), "semantic-query prompt should be listed");
  assert.ok(promptNames.includes("rerank"), "rerank prompt should be listed");
  assert.ok(promptNames.includes("cleanup"), "cleanup prompt should be listed");
  assert.ok(promptNames.includes("url-cleanup"), "url-cleanup prompt should be listed");

  const semanticQueryPrompt = await client.getPrompt({ name: "semantic-query" });
  const rerankPrompt = await client.getPrompt({ name: "rerank" });
  const cleanupPrompt = await client.getPrompt({ name: "cleanup" });
  const urlCleanupPrompt = await client.getPrompt({ name: "url-cleanup" });
  assert.ok(JSON.stringify(semanticQueryPrompt).includes("WEBSEARCH_OPENAI_QUERY_MODEL"));
  assert.ok(JSON.stringify(rerankPrompt).includes("WEBSEARCH_OPENAI_RERANK_MODEL"));
  assert.ok(JSON.stringify(cleanupPrompt).includes("WEBSEARCH_OPENAI_NOISE_MODEL"));
  assert.ok(JSON.stringify(urlCleanupPrompt).includes("WEBSEARCH_OPENAI_NOISE_MODEL"));

  console.log(
    JSON.stringify(
      {
        mode: "happy-path",
        mcpUrl: mcpUrl.toString(),
        tools: toolNames,
        contract: contractStructured,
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
  const toolCall =
    selectedTool === "crawl_url"
      ? { name: "crawl_url", arguments: { url: smokeUrl } }
      : { name: "search", arguments: { query: "mcp typed error", n: 1 } };
  try {
    const result = await client.callTool(
      toolCall,
      undefined,
      {
        onprogress: (event) => {
          progressEvents.push(event);
        }
      }
    );
    if (result.isError === true) {
      const data = extractErrorData(result);
      assertTypedErrorData(data);
      assertProgressIncludes(selectedTool === "crawl_url" ? "CRAWL_URL_FAILED" : "SEARCH_FAILED");

      console.log(
        JSON.stringify(
          {
            mode: "typed-error",
            tool: selectedTool,
            mcpUrl: mcpUrl.toString(),
            managed: managedTypedError,
            progress: progressEvents,
            error: data
          },
          null,
          2
        )
      );
      return;
    }
  } catch (error) {
    const data = extractErrorData(error);
    assertTypedErrorData(data);
    assertProgressIncludes(selectedTool === "crawl_url" ? "CRAWL_URL_FAILED" : "SEARCH_FAILED");

      console.log(
        JSON.stringify(
          {
            mode: "typed-error",
            tool: selectedTool,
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

  assert.fail(
    "Expected typed MCP error, but search succeeded because the running server did not hit an error path. " +
      "Use WEBSEARCH_SMOKE_MANAGED_TYPED_ERROR=true for a deterministic temporary server, or restart the " +
      "target with a broken SearXNG URL. If a normal smoke response is missing schemaVersion or status, " +
      "you may be testing a stale Docker image; rebuild with docker compose up --build."
  );
}

async function verifyCrawlUrlSmoke(): Promise<void> {
  const result = await client.callTool(
    {
      name: "crawl_url",
      arguments: { url: smokeUrl }
    },
    undefined,
    {
      onprogress: (event) => {
        progressEvents.push(event);
      }
    }
  );

  assertProgressIncludes("CRAWL_URL_START");
  assertProgressIncludes("CRAWL_URL_COMPLETE");
  assert.notEqual(result.isError, true);

  const structured = result.structuredContent as
    | {
        schemaVersion?: unknown;
        status?: unknown;
        sourceUrl?: unknown;
        cleanedText?: unknown;
        meta?: { counts?: unknown };
      }
    | undefined;
  assert.equal(structured?.schemaVersion, "v1");
  assert.equal(typeof structured?.status, "string");
  assert.equal(structured?.sourceUrl, new URL(smokeUrl).toString());

  console.log(
    JSON.stringify(
      {
        mode: "happy-path",
        tool: "crawl_url",
        mcpUrl: mcpUrl.toString(),
        progress: progressEvents,
        structured: {
          schemaVersion: structured?.schemaVersion,
          status: structured?.status,
          sourceUrl: structured?.sourceUrl,
          cleanedTextLength: typeof structured?.cleanedText === "string" ? structured.cleanedText.length : 0,
          counts: structured?.meta?.counts
        }
      },
      null,
      2
    )
  );
}

function assertProgressIncludes(stage: string): void {
  assert.ok(
    progressEvents.some((event) => JSON.stringify(event).includes(stage)),
    `${stage} progress event should be observed`
  );
}

function assertContractDocumentsSemanticSearch(contract: {
  tools?: Array<{ name?: unknown; description?: unknown }>;
  progressStages?: unknown[];
  toolChoice?: unknown;
} | undefined): void {
  const tools = contract?.tools ?? [];
  const search = tools.find((tool) => tool.name === "search");
  const semanticSearch = tools.find((tool) => tool.name === "semantic_search");
  const crawlUrl = tools.find((tool) => tool.name === "crawl_url");

  assert.ok(search, "contract should document search");
  assert.ok(semanticSearch, "contract should document semantic_search");
  assert.ok(crawlUrl, "contract should document crawl_url");
  assert.match(String(search.description), /classic|direct-query/i);
  assert.match(String(search.description), /intent/i);
  assert.match(String(semanticSearch.description), /recommended default/i);
  assert.match(String(semanticSearch.description), /natural-language/i);
  assert.match(String(crawlUrl.description), /known-source URL inspection/i);
  assert.ok(contract?.progressStages?.includes("QUERY_GENERATED"), "contract should document QUERY_GENERATED");
  assert.ok(contract?.progressStages?.includes("CRAWL_URL_COMPLETE"), "contract should document CRAWL_URL_COMPLETE");
  assert.ok(JSON.stringify(contract?.toolChoice).includes("semantic_search"), "contract should include tool-choice guidance");
  assert.ok(JSON.stringify(contract?.toolChoice).includes("crawl_url"), "contract should include crawl_url guidance");
}

function assertTypedErrorData(data: Record<string, unknown>): void {
  assert.equal(data.schemaVersion, "v1");
  assert.equal(typeof data.errorCode, "string");
  assert.equal(typeof data.stage, "string");
  assert.equal(typeof data.retryable, "boolean");
  assert.equal(typeof data.safeMessage, "string");
}

function extractErrorData(error: unknown): Record<string, unknown> {
  if (error && typeof error === "object" && "structuredContent" in error && isRecord(error.structuredContent)) {
    return error.structuredContent;
  }
  if (error && typeof error === "object" && "content" in error) {
    const text = extractFirstTextContent(error as Awaited<ReturnType<Client["callTool"]>>);
    const parsed = JSON.parse(text) as unknown;
    if (isRecord(parsed)) {
      return parsed;
    }
  }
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

function assertCurrentSearchContract(result: Awaited<ReturnType<Client["callTool"]>>): void {
  const structured = result.structuredContent as
    | { schemaVersion?: unknown; status?: unknown }
    | undefined;
  assert.equal(structured?.schemaVersion, "v1", staleRuntimeMessage("structuredContent.schemaVersion"));
  assert.equal(typeof structured?.status, "string", staleRuntimeMessage("structuredContent.status"));

  const text = extractFirstTextContent(result);
  const payload = JSON.parse(text) as { schemaVersion?: unknown; status?: unknown };
  assert.equal(payload.schemaVersion, "v1", staleRuntimeMessage("content[0].text.schemaVersion"));
  assert.equal(typeof payload.status, "string", staleRuntimeMessage("content[0].text.status"));
}

function staleRuntimeMessage(field: string): string {
  return `${field} is missing from the MCP response. This usually means the client is connected to a stale Docker image; rebuild and restart with docker compose up --build.`;
}

function parseResource(uri: string, read: Awaited<ReturnType<Client["readResource"]>>): unknown {
  const text = read.contents[0] && "text" in read.contents[0] ? read.contents[0].text : undefined;
  assert.equal(typeof text, "string", `${uri} should be a text resource`);
  assert.doesNotThrow(() => JSON.parse(text ?? ""), `${uri} should parse as JSON`);
  return JSON.parse(text ?? "");
}

function extractFirstTextContent(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const content = (result as { content?: unknown }).content;
  assert.ok(Array.isArray(content), staleRuntimeMessage("content"));
  const first = content[0];
  const text = isRecord(first) && typeof first.text === "string" ? first.text : undefined;
  assert.equal(typeof text, "string", staleRuntimeMessage("content[0].text"));
  return text ?? "";
}

async function startManagedTypedErrorServer(): Promise<{
  mcpUrl: URL;
  stop: () => Promise<void>;
}> {
  const port = Number.parseInt(process.env.WEBSEARCH_SMOKE_MANAGED_PORT ?? "31337", 10);
  assert.ok(Number.isInteger(port) && port > 0, "WEBSEARCH_SMOKE_MANAGED_PORT must be a valid port");

  const output: string[] = [];
  const server = spawn(process.execPath, ["dist/src/index.js"], {
    env: {
      ...process.env,
      WEBSEARCH_MCP_HOST: "127.0.0.1",
      WEBSEARCH_MCP_PORT: String(port),
      WEBSEARCH_SEARXNG_URL: "http://127.0.0.1:9"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  captureOutput(server, output);
  const baseUrl = new URL(`http://127.0.0.1:${port}`);

  try {
    await waitForHealthz(new URL("/healthz", baseUrl), () => output.join(""));
  } catch (error) {
    await stopProcess(server);
    throw error;
  }

  return {
    mcpUrl: new URL("/mcp", baseUrl),
    stop: () => stopProcess(server)
  };
}

function captureOutput(server: ManagedChildProcess, output: string[]): void {
  const append = (chunk: Buffer) => {
    output.push(chunk.toString("utf8"));
    if (output.join("").length > 8000) {
      output.splice(0, output.length - 1);
    }
  };
  server.stdout.on("data", append);
  server.stderr.on("data", append);
}

async function waitForHealthz(url: URL, getOutput: () => string): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Keep polling until the managed server is ready or the deadline expires.
    }
    await delay(200);
  }

  throw new Error(
    `Managed typed-error smoke server did not become healthy at ${url.toString()}.\n${getOutput()}`
  );
}

async function stopProcess(server: ManagedChildProcess): Promise<void> {
  if (server.exitCode !== null) {
    return;
  }

  server.kill("SIGTERM");
  await Promise.race([
    new Promise<void>((resolve) => server.once("exit", () => resolve())),
    delay(2_000).then(() => {
      if (server.exitCode === null) {
        server.kill("SIGKILL");
      }
    })
  ]);
}

async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}
