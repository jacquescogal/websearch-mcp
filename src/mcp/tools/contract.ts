import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import {
  buildCleanupPromptResource,
  buildProgressResource,
  buildRerankPromptResource,
  buildSemanticQueryPromptResource,
  buildToolChoiceResource,
  WebsearchResourceUri
} from "../resources.js";

export const WEBSEARCH_CONTRACT_VERSION = "v1";
export const WEBSEARCH_TOOL_NAMES = ["search", "semantic_search", "crawl_url", "contract"] as const;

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
  const toolChoice = buildToolChoiceResource();
  const semanticQuery = buildSemanticQueryPromptResource();
  const rerank = buildRerankPromptResource();
  const cleanup = buildCleanupPromptResource();

  return {
    schemaVersion: WEBSEARCH_CONTRACT_VERSION,
    tools: [
      {
        name: "search",
        description:
          "Classic direct-query search for exact keywords, known query strings, or client-controlled query execution. Advanced clients may pass optional intent to shape reranking and cleanup while skipping query generation."
      },
      {
        name: "semantic_search",
        description:
          "Recommended default for agent-style natural-language tasks. Accepts intent and n, generates one optimized SearXNG query, then returns the normal search response with meta.semantic.generatedQuery."
      },
      {
        name: "crawl_url",
        description:
          "Known-source URL inspection. Accepts one URL, crawls it directly without search or rerank, and returns mostly-full cleaned page text."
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
        uri: WebsearchResourceUri.ToolChoice,
        description: "Guidance and examples for choosing semantic_search, classic search, or advanced search.intent."
      },
      {
        uri: WebsearchResourceUri.SemanticQueryPrompt,
        description: `Active ${semanticQuery.promptName} prompt contract and semantic query generation constraints.`
      },
      {
        uri: WebsearchResourceUri.RerankPrompt,
        description: `Active ${rerank.promptName} prompt contract and reason codes.`
      },
      {
        uri: WebsearchResourceUri.CleanupPrompt,
        description: `Active ${cleanup.promptName} prompt contract and reason codes.`
      },
      {
        uri: WebsearchResourceUri.UrlCleanupPrompt,
        description: "Active url-cleanup prompt contract and removed-artifact reason codes."
      }
    ],
    prompts: [
      {
        name: semanticQuery.promptName,
        description: "Active semantic query prompt contract."
      },
      {
        name: rerank.promptName,
        description: "Active rerank prompt contract."
      },
      {
        name: cleanup.promptName,
        description: "Active cleanup prompt contract."
      },
      {
        name: "url-cleanup",
        description: "Active URL cleanup prompt contract."
      }
    ],
    methods: ["tools/list", "tools/call", "resources/list", "resources/read", "prompts/list", "prompts/get"],
    progressStages: progress.stages,
    toolChoice,
    examples: [
      {
        name: "Natural-language agent search",
        tool: "semantic_search",
        arguments: toolChoice.recommendedDefault.inputExample
      },
      {
        name: "Exact classic search",
        tool: "search",
        arguments: toolChoice.classicSearch.inputExample
      },
      {
        name: "Advanced exact query with intent-aware evidence",
        tool: "search",
        arguments: toolChoice.advancedClassicIntent.inputExample
      },
      {
        name: "Known URL inspection",
        tool: "crawl_url",
        arguments: toolChoice.crawlUrl.inputExample
      }
    ],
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
