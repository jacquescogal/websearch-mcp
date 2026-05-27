import assert from "node:assert/strict";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const mcpUrl = new URL(process.env.MCP_URL ?? "http://127.0.0.1:3000/mcp");
const client = new Client({
  name: "websearch-mcp-smoke",
  version: "0.1.0"
});

const progressEvents: unknown[] = [];

try {
  const transport = new StreamableHTTPClientTransport(mcpUrl);
  await client.connect(transport);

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

  assert.ok(
    progressEvents.some((event) => JSON.stringify(event).includes("SEARCH_START")),
    "SEARCH_START progress event should be observed"
  );
  assert.notEqual(result.isError, true);

  const structured = result.structuredContent as
    | { query?: unknown; count?: unknown; results?: unknown[] }
    | undefined;

  assert.equal(structured?.query, "mcp runtime");
  assert.equal(structured?.count, 2);
  assert.equal(structured?.results?.length, 2);

  console.log(
    JSON.stringify(
      {
        mcpUrl: mcpUrl.toString(),
        tools: tools.map((tool) => tool.name),
        progress: progressEvents,
        structured
      },
      null,
      2
    )
  );
} finally {
  await client.close();
}
