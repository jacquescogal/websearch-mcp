# Phase 5: Semantic Intent Search - Context

**Gathered:** 2026-05-28
**Status:** Ready for planning

<domain>

## Phase Boundary

Phase 5 adds intent-aware search behavior to the existing v1.0 websearch pipeline. It introduces a new `semantic_search` MCP tool that accepts natural-language intent, generates one optimized SearXNG query, and keeps the original intent attached through reranking, crawling, cleanup, snippets, and evidence extraction. It also adds optional `intent` support to the existing classic `search` tool so clients can keep direct query control while still getting intent-aware evidence.

This phase does not add the direct URL crawl-clean tool; that is Phase 6.

</domain>

<decisions>

## Implementation Decisions

### Tool Shape

- **D-01:** Add a separate MCP tool named `semantic_search`.
- **D-02:** `semantic_search` input is required `intent` plus optional `n`.
- **D-03:** `semantic_search.n` uses the same defaults, validation, and maximum result limit as the existing `search` tool.
- **D-04:** Keep the existing `search` tool as the classic/direct-query search path.
- **D-05:** `semantic_search` returns the same top-level response schema as `search`, with semantic-specific metadata added under `meta.semantic`.
- **D-06:** Document `semantic_search` as the recommended default for agent-style natural-language tasks.
- **D-07:** Document classic `search` as the right choice for exact keyword searches, known queries, or clients that explicitly want to control the SearXNG query.
- **D-08:** The difference between `semantic_search` and classic `search` must be documented across all MCP-facing and developer-facing surfaces: tool descriptions, `contract` tool, resources, prompt docs, and README.

### Classic Search With Optional Intent

- **D-09:** Add optional `intent` to classic `search` in Phase 5.
- **D-10:** `search({ query, n })` remains unchanged.
- **D-11:** `search({ query, intent, n })` skips query generation and uses the supplied `query` directly, but passes `intent` into reranking, cleanup, snippet generation, evidence extraction, and metadata.
- **D-12:** `search.intent` refines evidence only; `semantic_search.intent` drives both query generation and evidence.
- **D-13:** `search.intent` should appear in advanced examples only, not the main tool-choice examples, so the primary distinction remains clear.

### Query Generation

- **D-14:** `semantic_search` generates up to 3 query candidates internally.
- **D-15:** Execute exactly one selected generated query.
- **D-16:** Show the selected generated query by default in `meta.semantic`.
- **D-17:** Keep rejected query candidates in debug metadata only, behind the existing debug flag.
- **D-18:** Generated queries may use `site:` or source/domain constraints only when the user explicitly names a site, source, or source type in the intent.
- **D-19:** Do not aggressively infer authoritative domains during query generation; broad retrieval plus reranking should handle authority and relevance when the intent is not explicit.
- **D-20:** Always preserve the original `intent` and selected generated query in `meta.semantic`.
- **D-21:** If semantic query generation fails with a retryable model error, return a typed retryable error. Do not silently fall back to classic search or an unoptimized query.

### Intent-Aware Cleanup Output

- **D-22:** Use a hybrid result output: answer-oriented snippet plus grounded `evidenceExcerpt`.
- **D-23:** The answer-oriented snippet may synthesize across the crawled page, but only from crawled content for that page.
- **D-24:** `evidenceExcerpt` stays citation/source grounded.
- **D-25:** Do not synthesize across multiple pages inside a single result.
- **D-26:** Semantic cleanup should filter more strictly against the original intent than classic query-only cleanup.
- **D-27:** If every crawled candidate fails the intent match, return `empty` with clear metadata rather than filler results.
- **D-28:** Include categorical intent match per retained result: `high`, `medium`, or `low`.
- **D-29:** Returned results should normally be `high` or `medium`; `low` should usually be filtered unless retained for a clearly documented partial/diagnostic reason.
- **D-30:** Phase 5 should use one shared intent-aware cleanup path for both `search.intent` and `semantic_search`.
- **D-31:** Document an explicit future escape hatch: semantic search may split into a separate cleanup schema in a later milestone if the shared schema becomes too limiting.

### Metadata, Progress, and Contract Visibility

- **D-32:** Add a semantic-specific progress stage `QUERY_GENERATED` between `SEARCH_START` and `SEARCH_RESULTS`.
- **D-33:** `semantic_search` progress total is `7`; classic `search` remains `6`.
- **D-34:** Classic `search` with optional `intent` does not emit `QUERY_GENERATED`.
- **D-35:** Default `meta.semantic` includes original intent, selected generated query, model, and short rationale.
- **D-36:** Rejected query candidates stay in debug metadata behind the existing debug flag.
- **D-37:** Contract and docs include concrete examples showing when to use `semantic_search` versus classic `search`.
- **D-38:** Main examples should recommend `semantic_search` for agent-style natural-language tasks.
- **D-39:** Advanced examples should show classic `search` with optional `intent` for clients that know the exact query but want intent-aware evidence cleanup.

### the agent's Discretion

- The planner may choose exact module names and file structure, but should reuse the existing search pipeline, MCP tool registration, progress reporter, typed-error mapper, prompt resource, and test patterns where practical.
- The planner may decide whether query generation is implemented as a standalone search module or a semantic-pipeline wrapper, as long as the tool contracts and metadata decisions above are preserved.

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Planning Scope

- `.planning/ROADMAP.md` — Phase 5 goal, requirements, and success criteria.
- `.planning/REQUIREMENTS.md` — v1.1 requirement IDs and traceability for SEM and INTENT requirements.
- `.planning/PROJECT.md` — current milestone goals, constraints, and project-level decisions.

### Existing Search Pipeline

- `src/mcp/tools/search.ts` — current classic `search` tool input/output registration, progress, logging, and typed-error handling.
- `src/search/pipeline.ts` — current search, rerank, crawl, cleanup, fallback crawling, metadata, and status assembly pipeline.
- `src/search/types.ts` — current search response, metadata, progress, cleanup, crawl, and debug types.
- `src/search/reranker.ts` — current OpenAI structured reranking path and no-fallback model error behavior.
- `src/search/cleanup.ts` — current OpenAI structured cleanup path and cleanup failure behavior.
- `src/mcp/progress.ts` — current progress stages and progress totals.
- `src/mcp/errors.ts` — current typed MCP error mapping.
- `src/mcp/tools/contract.ts` — current tool-visible contract fallback.
- `src/mcp/server.ts` — current MCP tool/resource/prompt registration.

### Prompt and Contract Surfaces

- `src/prompts/rerank.ts` — current rerank developer instructions.
- `src/prompts/cleanup.ts` — current cleanup developer instructions.
- `src/mcp/resources.ts` — current progress and prompt resources.
- `src/mcp/prompts.ts` — current prompt registration.
- `scripts/smoke-mcp.ts` — current full MCP contract smoke coverage and typed-error smoke mode.

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `createSearchPipeline` in `src/search/pipeline.ts`: likely base for both classic `search.intent` and `semantic_search`; currently accepts `query` only and passes that query into rerank and cleanup.
- `registerSearchTool` in `src/mcp/tools/search.ts`: established pattern for tool schema, progress reporter, lifecycle logging, structuredContent, JSON text content, and typed error response.
- OpenAI structured-output pattern in `src/search/reranker.ts` and `src/search/cleanup.ts`: reusable for semantic query generation with a new schema and prompt.
- `createSearchProgressReporter` in `src/mcp/progress.ts`: should be extended or generalized so classic search keeps total `6` while semantic search uses total `7`.
- Contract/resource/prompt registration in `src/mcp/tools/contract.ts`, `src/mcp/resources.ts`, and `src/mcp/prompts.ts`: must be updated so clients can choose correctly between classic and semantic search.

### Established Patterns

- Model-dependent stages fail typed rather than silently falling back.
- Safe-search enforcement happens in the SearXNG client and should not be weakened by semantic query generation.
- Debug-only metadata is already controlled by `WEBSEARCH_DEBUG_METADATA`; rejected query candidates should follow that pattern.
- Normal tool results include both `structuredContent` and JSON text content.
- Typed tool errors return `isError: true` with stable `schemaVersion`, `status`, `errorCode`, `stage`, `retryable`, and `safeMessage`.

### Integration Points

- Extend search input schema to accept optional `intent` without changing existing `search({ query, n })` behavior.
- Add a new semantic query generation module and schema, likely near `src/search/`.
- Add a `semantic_search` MCP tool registration and register it in `createWebsearchMcpServer`.
- Extend pipeline input/context types so intent and generated-query metadata can travel through rerank, cleanup, result assembly, logs, and response metadata.
- Update prompt resources and contract docs so `semantic_search`, `search`, and `search.intent` are clearly differentiated.

</code_context>

<specifics>

## Specific Ideas

- `semantic_search` is the natural-language default for agent clients.
- Classic `search` remains available for exact keyword or known-query control.
- `search.intent` is an advanced bridge: exact query from client, semantic cleanup from server.
- Example documentation should show:
  - `semantic_search`: agent wants to express an information need in natural language.
  - `search`: client has an exact query or search operator expression.
  - `search` with `intent`: client has an exact query but wants snippets/evidence shaped around a richer intent.

</specifics>

<deferred>

## Deferred Ideas

- Splitting semantic cleanup into its own schema is deferred until the shared intent-aware cleanup path proves insufficient.
- Multi-query semantic search fanout remains out of scope for v1.1.

</deferred>

---

*Phase: 5-Semantic Intent Search*
*Context gathered: 2026-05-28*
