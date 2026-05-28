import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import {
  buildCleanupPromptResource,
  buildProgressResource,
  buildRerankPromptResource,
  WebsearchResourceUri
} from "../resources.js";

export const WEBSEARCH_CONTRACT_VERSION = "v1";
export const WEBSEARCH_TOOL_NAMES = ["search", "contract"] as const;

const contractOutputSchema = z
  .object({
    schemaVersion: z.literal("v1"),
    tools: z.array(z.object({ name: z.string(), description: z.string() })),
    resources: z.array(z.object({ uri: z.string(), description: z.string() })),
    prompts: z.array(z.object({ name: z.string(), description: z.string() })),
    methods: z.array(z.string()),
    progressStages: z.array(z.string()),
    typedErrorFields: z.array(z.string()),
    safetyBoundary: z.string()
  })
  .loose();

export type ContractToolPayload = z.infer<typeof contractOutputSchema>;

export function buildContractToolPayload(): ContractToolPayload {
  const progress = buildProgressResource();
  const rerank = buildRerankPromptResource();
  const cleanup = buildCleanupPromptResource();

  return {
    schemaVersion: WEBSEARCH_CONTRACT_VERSION,
    tools: [
      {
        name: "search",
        description: "Search the web through local SearXNG, rerank candidates, crawl selected pages, and return clean evidence."
      },
      {
        name: "contract",
        description: "Inspect the v1 MCP contract from clients that only expose tools."
      }
    ],
    resources: [
      {
        uri: WebsearchResourceUri.Progress,
        description: "Stable progress stage contract and progress metadata fields."
      },
      {
        uri: WebsearchResourceUri.RerankPrompt,
        description: `Active ${rerank.promptName} prompt contract and reason codes.`
      },
      {
        uri: WebsearchResourceUri.CleanupPrompt,
        description: `Active ${cleanup.promptName} prompt contract and reason codes.`
      }
    ],
    prompts: [
      {
        name: rerank.promptName,
        description: "Active rerank prompt contract."
      },
      {
        name: cleanup.promptName,
        description: "Active cleanup prompt contract."
      }
    ],
    methods: ["tools/list", "tools/call", "resources/list", "resources/read", "prompts/list", "prompts/get"],
    progressStages: progress.stages,
    typedErrorFields: ["errorCode", "stage", "retryable", "safeMessage"],
    safetyBoundary:
      "Websearch MCP is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions."
  };
}

export function registerContractTool(server: McpServer): void {
  server.registerTool(
    "contract",
    {
      title: "Contract",
      description: "Inspect the v1 Websearch MCP contract from tool-only MCP clients.",
      outputSchema: contractOutputSchema
    },
    async () => {
      const payload = buildContractToolPayload();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(payload)
          }
        ],
        structuredContent: payload
      };
    }
  );
}
