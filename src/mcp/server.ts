import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { RuntimeConfig } from "../config.js";
import { registerWebsearchPrompts } from "./prompts.js";
import { registerWebsearchResources } from "./resources.js";
import { registerContractTool } from "./tools/contract.js";
import { registerCrawlUrlTool } from "./tools/crawl-url.js";
import { registerSearchTool } from "./tools/search.js";
import { registerSemanticSearchTool } from "./tools/semantic-search.js";

export function createWebsearchMcpServer(config: RuntimeConfig): McpServer {
  const server = new McpServer({
    name: "websearch-mcp",
    version: "0.1.0"
  });

  registerSearchTool(server, config);
  registerSemanticSearchTool(server, config);
  registerCrawlUrlTool(server, config);
  registerContractTool(server);
  registerWebsearchResources(server);
  registerWebsearchPrompts(server);

  return server;
}
