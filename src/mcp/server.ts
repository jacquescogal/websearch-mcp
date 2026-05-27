import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { RuntimeConfig } from "../config.js";
import { registerSearchTool } from "./tools/search.js";

export function createWebsearchMcpServer(config: RuntimeConfig): McpServer {
  const server = new McpServer({
    name: "websearch-mcp",
    version: "0.1.0"
  });

  registerSearchTool(server, config);

  return server;
}
