# Phase 03 Pattern Map: Crawl, Noise Reduction, and Result Assembly

**Date:** 2026-05-27
**Phase:** 03-crawl-noise-reduction-and-result-assembly

## Existing Patterns to Reuse

### Configuration

- **File:** `src/config.ts`
- **Pattern:** Parse env values into `RuntimeConfig`, validate bounds immediately, and throw clear startup/config errors.
- **Use in Phase 3:** Add crawl4ai URL, crawl timeout, crawl concurrency, crawl max pages, cleanup model, excerpt cap, debug cap, and optional debug metadata flag. Preserve hard max result behavior.

### Search Pipeline Orchestration

- **File:** `src/search/pipeline.ts`
- **Pattern:** `createSearchPipeline(config, dependencies)` wires default dependencies but allows tests to inject fakes.
- **Use in Phase 3:** Extend dependencies with `crawlCandidates` and `cleanupCandidates`. Keep the pipeline testable without real SearXNG, crawl4ai, or OpenAI calls.

### OpenAI Structured Outputs

- **Files:** `src/search/reranker.ts`, `src/search/rerank-schema.ts`, `src/prompts/rerank.ts`
- **Pattern:** Separate Zod schema, model wrapper, developer instructions, injectable client, timeout handling, and local invariant validation.
- **Use in Phase 3:** Mirror this for cleanup in `cleanup-schema.ts`, `cleanup.ts`, and `prompts/cleanup.ts`.

### HTTP Client Normalization

- **File:** `src/search/searxng-client.ts`
- **Pattern:** Build URL from trusted config, use native `fetch`, apply timeout, reject non-OK/malformed responses, normalize external data to internal typed candidates.
- **Use in Phase 3:** Implement `crawl4ai-client.ts` with the same shape. Normalize crawl4ai response fields to one `CrawledCandidate` contract.

### Test Style

- **Files:** `test/search-tool.test.ts`, `test/searxng-client.test.ts`, `test/reranker.test.ts`
- **Pattern:** Node `test`, strict assertions, local HTTP servers for client behavior, fake OpenAI clients for model behavior, dependency injection for pipelines.
- **Use in Phase 3:** Add `crawl4ai-client.test.ts`, `cleanup.test.ts`, and focused pipeline tests using injected search/rerank/crawl/cleanup functions.

### MCP Tool Response

- **File:** `src/mcp/tools/search.ts`
- **Pattern:** Tool validates input, emits `SEARCH_START`, delegates to pipeline, returns both text JSON and `structuredContent`.
- **Use in Phase 3:** Keep this thin. Do not put crawl/cleanup logic inside the MCP tool registration.

## Files to Create

- `src/search/crawl4ai-client.ts` — crawl4ai HTTP client and response normalizer.
- `src/search/cleanup-schema.ts` — Zod schema and reason/status enums for cleanup structured outputs.
- `src/search/cleanup.ts` — OpenAI cleanup model wrapper with config/model errors and invariant checks.
- `src/prompts/cleanup.ts` — developer instructions for source-grounded cleanup/filtering.
- `test/crawl4ai-client.test.ts` — timeout, non-OK, malformed, success normalization, retry classification.
- `test/cleanup.test.ts` — structured output success, missing config, model error, unknown IDs, overlap, restricted retained guard.
- `test/search-pipeline-clean-results.test.ts` — end-to-end injected pipeline behavior for complete, partial, empty, fallback fill, and failure metadata.

## Files to Modify

- `src/config.ts` — promote Phase 3 env vars into active config.
- `src/search/types.ts` — extend result, crawl, cleanup, status, count, and debug metadata types.
- `src/search/pipeline.ts` — integrate crawl and cleanup after rerank.
- `docker-compose.yml` — add crawl4ai service and env pass-through.
- `.env.example` — move crawl/noise vars from future placeholders to active Phase 3 config.
- `README.md` — document active clean search behavior, crawl4ai service, cleanup model config, partial/empty semantics.
- Existing tests with `SearchPipelineResponse` fixtures — update to include Phase 3 status/count/metadata as needed.

## Implementation Notes

- Keep Phase 4 out of scope: do not add MCP resources, full progress enum docs, or a broad typed error taxonomy.
- Preserve Phase 2 decisions: reranking happens before crawl, missing reranker config still fails clearly, and crawl candidates originate from selected reranked candidates only.
- Do not expose crawl4ai to host ports by default unless local testing requires it; Compose `expose` is sufficient for the MCP server.
- Avoid a root-level discriminated union in the cleanup Zod schema because OpenAI Structured Outputs requires a root object.

## PATTERN MAPPING COMPLETE
