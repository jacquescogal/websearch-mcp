import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { cleanupDeveloperInstructions } from "../prompts/cleanup.js";
import { rerankDeveloperInstructions } from "../prompts/rerank.js";
import { semanticQueryDeveloperInstructions } from "../prompts/semantic-query.js";
import { urlCleanupDeveloperInstructions } from "../prompts/url-cleanup.js";
import { cleanupReasonCodeSchema } from "../search/cleanup-schema.js";
import { rejectedReasonCodeSchema } from "../search/rerank-schema.js";
import { urlCleanupRemovedReasonCodeSchema } from "../search/url-cleanup-schema.js";
import {
  CRAWL_URL_PROGRESS_TOTAL,
  ProgressStage,
  SEARCH_PROGRESS_TOTAL,
  SEMANTIC_SEARCH_PROGRESS_TOTAL
} from "./progress.js";

const RESOURCE_MIME_TYPE = "application/json";

export const WebsearchResourceUri = {
  Progress: "websearch://progress",
  ToolChoice: "websearch://tool-choice",
  SemanticQueryPrompt: "websearch://prompts/semantic-query",
  RerankPrompt: "websearch://prompts/rerank",
  CleanupPrompt: "websearch://prompts/cleanup",
  UrlCleanupPrompt: "websearch://prompts/url-cleanup"
} as const;

export function registerWebsearchResources(server: McpServer): void {
  registerJsonResource(server, "progress-contract", WebsearchResourceUri.Progress, "Progress Contract", () =>
    buildProgressResource()
  );
  registerJsonResource(server, "tool-choice-contract", WebsearchResourceUri.ToolChoice, "Tool Choice Contract", () =>
    buildToolChoiceResource()
  );
  registerJsonResource(
    server,
    "semantic-query-prompt-contract",
    WebsearchResourceUri.SemanticQueryPrompt,
    "Semantic Query Prompt Contract",
    () => buildSemanticQueryPromptResource()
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
  registerJsonResource(
    server,
    "url-cleanup-prompt-contract",
    WebsearchResourceUri.UrlCleanupPrompt,
    "URL Cleanup Prompt Contract",
    () => buildUrlCleanupPromptResource()
  );
}

export function buildProgressResource() {
  const classicStages = [
    ProgressStage.SearchStart,
    ProgressStage.SearchResults,
    ProgressStage.RerankComplete,
    ProgressStage.CrawlComplete,
    ProgressStage.CleanupComplete,
    ProgressStage.SearchComplete
  ];
  const semanticSearchStages = [
    ProgressStage.SearchStart,
    ProgressStage.QueryGenerated,
    ProgressStage.SearchResults,
    ProgressStage.RerankComplete,
    ProgressStage.CrawlComplete,
    ProgressStage.CleanupComplete,
    ProgressStage.SearchComplete
  ];
  const crawlUrlStages = [
    ProgressStage.CrawlUrlStart,
    ProgressStage.CrawlUrlFetched,
    ProgressStage.CrawlUrlCleaned,
    ProgressStage.CrawlUrlComplete
  ];

  return {
    schemaVersion: "v1",
    resourceType: "progress-contract",
    stages: Object.values(ProgressStage),
    total: SEARCH_PROGRESS_TOTAL,
    classicSearch: {
      total: SEARCH_PROGRESS_TOTAL,
      stages: classicStages
    },
    semanticSearch: {
      total: SEMANTIC_SEARCH_PROGRESS_TOTAL,
      stages: semanticSearchStages,
      queryGeneratedStage: ProgressStage.QueryGenerated
    },
    crawlUrl: {
      total: CRAWL_URL_PROGRESS_TOTAL,
      stages: crawlUrlStages,
      failureStage: ProgressStage.CrawlUrlFailed
    },
    descriptionMarkdown:
      "`search` progress uses a fixed six-step sequence. `semantic_search` uses seven steps by inserting `QUERY_GENERATED` between `SEARCH_START` and `SEARCH_RESULTS`. `crawl_url` uses four steps for direct URL fetch and cleanup, ending in `CRAWL_URL_COMPLETE` or `CRAWL_URL_FAILED`. Details are in `_meta`. The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions.",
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

export function buildToolChoiceResource() {
  return {
    schemaVersion: "v1",
    resourceType: "tool-choice-contract",
    recommendedDefault: {
      tool: "semantic_search",
      useWhen: "Agent-style natural-language tasks where the client wants the server to craft one optimized SearXNG query.",
      inputExample: {
        intent: "Find current MCP progress notification documentation with implementation examples.",
        n: 5
      },
      progressTotal: SEMANTIC_SEARCH_PROGRESS_TOTAL,
      progressIncludes: ProgressStage.QueryGenerated
    },
    classicSearch: {
      tool: "search",
      useWhen: "Exact keyword searches, known query strings, or client-controlled query execution.",
      inputExample: {
        query: "MCP progress notifications",
        n: 5
      },
      progressTotal: SEARCH_PROGRESS_TOTAL
    },
    advancedClassicIntent: {
      tool: "search",
      useWhen: "The client must execute an exact query but still wants intent-aware reranking, cleanup, snippets, and evidence.",
      inputExample: {
        query: "site:modelcontextprotocol.io progress notifications",
        intent: "Find implementation details for MCP progress notifications.",
        n: 5
      },
      queryGeneration: "skipped"
    },
    crawlUrl: {
      tool: "crawl_url",
      useWhen: "Known URL inspection where the client already has the source URL and wants mostly-full cleaned page text.",
      inputExample: {
        url: "https://example.com/source"
      },
      queryGeneration: "skipped",
      search: "skipped",
      rerank: "skipped",
      output: "mostly-full Markdown-like cleanedText"
    },
    semanticMetadataMarkdown:
      "`semantic_search` responses include `meta.semantic.intent` and `meta.semantic.generatedQuery` with the selected query, model, and rationale. Rejected generated query candidates are debug-only and are not part of default response metadata."
  };
}

export function buildSemanticQueryPromptResource() {
  return {
    schemaVersion: "v1",
    resourceType: "prompt-contract",
    promptName: "semantic-query",
    modelEnvVar: "WEBSEARCH_OPENAI_QUERY_MODEL",
    fallbackModelEnvVar: "WEBSEARCH_OPENAI_RERANK_MODEL",
    developerInstructions: semanticQueryDeveloperInstructions,
    schemaNotesMarkdown:
      "The semantic query model receives only the supplied natural-language intent and returns one selected SearXNG query plus up to two rejected query candidates. Only the selected query executes.",
    validationConstraintsMarkdown:
      "The selected query must be non-empty, generated candidates are capped at three total, rejected candidates are debug-only, and generated queries must preserve the local safe-search and non-proxy boundary.",
    safetyBoundaryMarkdown:
      "The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions."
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

export function buildUrlCleanupPromptResource() {
  return {
    schemaVersion: "v1",
    resourceType: "prompt-contract",
    promptName: "url-cleanup",
    modelEnvVar: "WEBSEARCH_OPENAI_NOISE_MODEL",
    developerInstructions: urlCleanupDeveloperInstructions,
    reasonCodes: urlCleanupRemovedReasonCodeSchema.options,
    schemaNotesMarkdown:
      "The URL cleanup model returns mostly-full Markdown-like `cleanedText`, optional title, `status: cleaned`, removed artifact notes, and optional warnings for partial or incomplete crawls.",
    validationConstraintsMarkdown:
      "`cleanedText` may be empty only when the crawled content has no usable page body. The model must preserve useful page structure and must not summarize into search-style snippets.",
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
