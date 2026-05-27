import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { cleanupDeveloperInstructions } from "../prompts/cleanup.js";
import { rerankDeveloperInstructions } from "../prompts/rerank.js";
import { cleanupReasonCodeSchema } from "../search/cleanup-schema.js";
import { rejectedReasonCodeSchema } from "../search/rerank-schema.js";
import { ProgressStage, SEARCH_PROGRESS_TOTAL } from "./progress.js";

const RESOURCE_MIME_TYPE = "application/json";

export const WebsearchResourceUri = {
  Progress: "websearch://progress",
  RerankPrompt: "websearch://prompts/rerank",
  CleanupPrompt: "websearch://prompts/cleanup"
} as const;

export function registerWebsearchResources(server: McpServer): void {
  registerJsonResource(server, "progress-contract", WebsearchResourceUri.Progress, "Progress Contract", () =>
    buildProgressResource()
  );
  registerJsonResource(server, "rerank-prompt-contract", WebsearchResourceUri.RerankPrompt, "Rerank Prompt Contract", () =>
    buildRerankPromptResource()
  );
  registerJsonResource(
    server,
    "cleanup-prompt-contract",
    WebsearchResourceUri.CleanupPrompt,
    "Cleanup Prompt Contract",
    () => buildCleanupPromptResource()
  );
}

export function buildProgressResource() {
  return {
    schemaVersion: "v1",
    resourceType: "progress-contract",
    stages: Object.values(ProgressStage),
    total: SEARCH_PROGRESS_TOTAL,
    descriptionMarkdown:
      "Search progress uses a fixed six-step sequence with details in `_meta`. The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions.",
    metaFields: [
      "stage",
      "status",
      "counts.requested",
      "counts.returned",
      "counts.searched",
      "counts.rerankedSelected",
      "counts.crawlAttempted",
      "counts.crawlFailed",
      "counts.cleanupRetained",
      "counts.cleanupFiltered",
      "failedStage",
      "errorCode",
      "retryable",
      "safeMessage"
    ]
  };
}

export function buildRerankPromptResource() {
  return {
    schemaVersion: "v1",
    resourceType: "prompt-contract",
    promptName: "rerank",
    modelEnvVar: "WEBSEARCH_OPENAI_RERANK_MODEL",
    developerInstructions: rerankDeveloperInstructions,
    reasonCodes: rejectedReasonCodeSchema.options,
    schemaNotesMarkdown:
      "The rerank model returns `selected` candidates with `candidateId`, contiguous `rank`, `score`, `reason`, and `evidence`, plus `rejected` candidates with a stable `reasonCode`.",
    validationConstraintsMarkdown:
      "Selected and rejected candidate IDs must come from supplied search candidates, selected ranks must be contiguous from 1, and selected/rejected IDs must not overlap.",
    safetyBoundaryMarkdown:
      "The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions."
  };
}

export function buildCleanupPromptResource() {
  return {
    schemaVersion: "v1",
    resourceType: "prompt-contract",
    promptName: "cleanup",
    modelEnvVar: "WEBSEARCH_OPENAI_NOISE_MODEL",
    developerInstructions: cleanupDeveloperInstructions,
    reasonCodes: cleanupReasonCodeSchema.options,
    schemaNotesMarkdown:
      "The cleanup model returns `retained` evidence with `candidateId`, `evidenceExcerpt`, `citationUrl`, `qualityScore`, and `reason`, plus `filtered` candidates with a stable `reasonCode`.",
    validationConstraintsMarkdown:
      "Retained and filtered IDs must come from crawled candidates, citation URL must match the crawled candidate URL, excerpts must stay within the configured limit, and restricted candidates cannot be retained.",
    safetyBoundaryMarkdown:
      "The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions."
  };
}

function registerJsonResource(
  server: McpServer,
  name: string,
  uri: string,
  title: string,
  payload: () => unknown
): void {
  server.registerResource(
    name,
    uri,
    {
      title,
      description: `${title} for Websearch MCP clients.`,
      mimeType: RESOURCE_MIME_TYPE
    },
    () => ({
      contents: [
        {
          uri,
          mimeType: RESOURCE_MIME_TYPE,
          text: JSON.stringify(payload())
        }
      ]
    })
  );
}
