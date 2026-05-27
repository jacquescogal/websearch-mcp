---
phase: 04-mcp-contract-resources-observability-and-verification
type: patterns
generated: 2026-05-28
---

# Phase 04 Pattern Map

## Closest Existing Analogs

### MCP Registration

- `src/mcp/server.ts` registers the MCP server and currently delegates tool registration to `registerSearchTool`.
- `src/mcp/tools/search.ts` is the pattern for registering MCP capabilities with typed config and callback behavior.
- New resource and prompt registration should follow the same explicit module style: `registerWebsearchResources(server)` and `registerWebsearchPrompts(server)`.

### Progress

- `src/mcp/progress.ts` is the source for progress stages and notification shape.
- Existing `notifySearchStart(extra)`:
  - Reads `extra._meta?.progressToken`.
  - Returns without side effects when no token exists.
  - Sends `notifications/progress` with `message` and `_meta.stage`.
- Extend this module rather than creating separate progress notification code in tool/pipeline files.

### Search Pipeline Injection

- `createSearchPipeline(config, dependencies)` already accepts dependency injection for search/rerank/crawl/cleanup/privacy/rate-limit.
- Add progress/log observers as dependency-style callbacks or local context parameters instead of importing MCP SDK types into `src/search`.
- Tests already use fake dependencies heavily in `test/search-pipeline-clean-results.test.ts` and `test/search-tool.test.ts`.

### OpenAI Prompt Contracts

- `src/prompts/rerank.ts` and `src/prompts/cleanup.ts` export active developer instruction strings.
- `src/search/rerank-schema.ts` and `src/search/cleanup-schema.ts` export active Zod schemas and reason-code enums.
- MCP resources/prompts should import these modules and summarize them; do not duplicate strings manually.

### Error Classes

- `src/search/reranker.ts` defines `RerankConfigurationError`, `RerankInvariantError`, and `RerankModelError`.
- `src/search/cleanup.ts` defines `CleanupConfigurationError`, `CleanupInvariantError`, and `CleanupModelError`.
- `src/search/crawl4ai-client.ts` classifies crawl failures into `CrawlFailureReason`.
- `src/search/pipeline.ts` already sanitizes crawl errors for metadata. Phase 4 should map thrown execution failures to safe MCP error data.

### Smoke Client

- `scripts/smoke-mcp.ts` already:
  - connects with `StreamableHTTPClientTransport`;
  - lists tools;
  - calls `search`;
  - captures progress via `onprogress`;
  - checks `structuredContent`.
- Extend this script for resources/prompts and one deterministic typed error path.

## Files Likely Created

- `src/mcp/errors.ts`
- `src/mcp/resources.ts`
- `src/mcp/prompts.ts`
- `src/mcp/logging.ts`
- `test/mcp-errors.test.ts`
- `test/mcp-resources.test.ts`
- `test/mcp-prompts.test.ts`
- `test/mcp-logging.test.ts`

## Files Likely Modified

- `src/mcp/server.ts`
- `src/mcp/tools/search.ts`
- `src/mcp/progress.ts`
- `src/search/pipeline.ts`
- `src/search/types.ts`
- `scripts/smoke-mcp.ts`
- `README.md`
- `.env.example` only if final smoke/error toggles need documented config.

## Implementation Notes

- Keep raw query text out of logs. Use a hash helper.
- Keep raw crawl content and cleaned excerpts out of logs and progress metadata.
- Keep `partial` and `empty` as successful tool results.
- Use `websearch://` static resource URIs only; resource templates are unnecessary in Phase 4.
- Register prompt names as `rerank` and `cleanup`; resource URIs are `websearch://prompts/rerank` and `websearch://prompts/cleanup`.
