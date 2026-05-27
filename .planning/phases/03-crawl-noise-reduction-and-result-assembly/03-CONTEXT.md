# Phase 3: Crawl, Noise Reduction, and Result Assembly - Context

**Gathered:** 2026-05-27
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase turns the Phase 2 ranked search pipeline into clean web evidence for MCP agent clients. The `search` tool should crawl only bounded reranked candidates, clean and filter crawled content, and return up to the requested `n` relevant results with concise evidence excerpts, source URLs, status, ranking metadata, crawl metadata, and filter/failure metadata.

Phase 3 does not add a separate URL-only crawl tool, MCP prompt/template resources, full progress-token documentation, a broad typed error taxonomy, structured lifecycle logging, or advanced cache/source-quality profiles. Those remain later or deferred capabilities.

</domain>

<decisions>
## Implementation Decisions

### Clean Result Shape

- **D-01:** Normal `results[]` entries should contain concise cleaned evidence excerpts, not full page dumps.
- **D-02:** Full cleaned page text from crawl4ai may be returned only through debug metadata, and must be size-capped.
- **D-03:** Evidence excerpt length should use a configurable cap with a medium default suitable for agent evidence, roughly in the 1,500-2,500 character range unless planning finds a better local default.
- **D-04:** Normal result entries should stay focused on minimal evidence fields. Full trace details belong in metadata/debug fields.

### `n` After Filtering

- **D-05:** The pipeline should use a two-pass fallback. Crawl the top `n` reranked candidates first, then crawl extra reranked candidates only if cleanup would otherwise return too few results.
- **D-06:** Responses are best effort after filtering. The tool may return zero or more clean results, but must explicitly communicate the final state and counts.
- **D-07:** The response should include both a simple top-level status such as `complete`, `partial`, or `empty`, and detailed requested/returned/filtered/failure counts in metadata.
- **D-08:** Fallback crawl work must be bounded by a dedicated configurable crawl candidate cap, lower than or equal to the rerank candidate pool.

### Failure Behavior

- **D-09:** Transient crawl failures should be retried once. If retry fails, the candidate should be excluded from normal `results[]` and represented in metadata only.
- **D-10:** If cleanup fails for an individual crawled candidate, exclude that candidate, record the cleanup failure in metadata, and continue with other usable candidates.
- **D-11:** If the cleanup model is globally unavailable, misconfigured, or cannot be called at all, fail clearly rather than returning uncleaned crawl output or search-only snippets as if cleanup succeeded.
- **D-12:** If every crawl fails or every candidate is filtered out after the pipeline otherwise completed, return `status: "empty"` with zero results and full failure/filter metadata instead of treating that as infrastructure failure.

### Cleanup Strictness

- **D-13:** Cleanup should use balanced filtering: remove obvious junk, unsafe, duplicate, irrelevant, boilerplate-heavy, and low-information results, but keep thin pages when they are authoritative or source-of-record pages.
- **D-14:** For duplicate or near-duplicate pages, prefer official/source-of-record pages even when they ranked slightly lower.
- **D-15:** Unsafe, paywalled, CAPTCHA-blocked, authentication-required, or otherwise access-restricted pages should be filtered and explained. The server must not bypass these restrictions.
- **D-16:** Normal responses should always include summary filtered counts and reason categories. Detailed candidate-level filter reasons should be debug-only.

### the agent's Discretion

The agent may choose module boundaries, exact schema field names, crawl4ai client wrapper shape, excerpt generation mechanics, retry classification, timeout defaults, and test fixture structure during planning and implementation, as long as the decisions above and Phase 3 requirements are preserved.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Scope

- `.planning/PROJECT.md` — Product framing, core value, local-first privacy boundary, and pipeline constraints.
- `.planning/REQUIREMENTS.md` — Phase 3 requirements for crawling, noise reduction, and performance bounds.
- `.planning/ROADMAP.md` — Phase 3 goal, success criteria, and boundary against Phase 4 contract/resource work.
- `.planning/STATE.md` — Current workflow state and Phase 3 status.
- `AGENTS.md` — Repository instructions and GSD workflow constraints.

### Prior Phase Context

- `.planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md` — Locked generic MCP Streamable HTTP service decisions and local Docker runtime expectations.
- `.planning/phases/02-safe-search-reranking-and-local-privacy-rotation/02-CONTEXT.md` — Locked strict safe search, full reranking metadata, selected-only crawl candidate selection, fail-closed reranking, and fixed one-hour local privacy rotation decisions.

### Implementation Surfaces

- `src/mcp/tools/search.ts` — Current MCP `search` tool registration, input schema, progress start call, and structured response pattern.
- `src/search/pipeline.ts` — Current search/rerank orchestration and selected `crawlCandidates` output that Phase 3 should consume.
- `src/search/types.ts` — Current search, rerank, crawl candidate, and pipeline response types that Phase 3 will extend.
- `src/search/reranker.ts` — Existing OpenAI structured-output pattern, model configuration error behavior, timeout handling, and invariant validation style.
- `src/config.ts` — Existing environment parsing, hard caps, timeout configuration, and validation style for new crawl/noise settings.
- `.env.example` — Existing future crawl4ai and noise-reduction environment names to promote into active configuration.
- `docker-compose.yml` — Compose boundary where crawl4ai service wiring should be added or enabled.
- `README.md` — Runtime contract and documentation surface that must be updated when Phase 3 makes crawl/noise active.

No external specs were referenced during discussion.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- `createSearchPipeline` in `src/search/pipeline.ts` already performs the ordered search -> rerank pipeline, maps selected reranked candidates, and returns `crawlCandidates` capped to the selected ranked set.
- `SearchPipelineResponse` in `src/search/types.ts` already centralizes the structured response returned through MCP `structuredContent`.
- `loadConfig` in `src/config.ts` already validates numeric caps and timeouts and should be extended for active crawl4ai, cleanup model, excerpt, debug, and crawl cap settings.
- `rerankCandidates` in `src/search/reranker.ts` provides the closest existing pattern for OpenAI Responses API structured parsing, configuration errors, model errors, timeout behavior, and schema validation.

### Established Patterns

- Runtime code is TypeScript ESM with explicit typed modules under `src/search` and `src/mcp`.
- Tests use `node:test` and dependency injection around pipeline boundaries.
- MCP tool responses return both JSON text content and `structuredContent`.
- Phase 2 intentionally fails clearly when required OpenAI reranking configuration is missing; Phase 3 should follow the same fail-closed pattern for globally unavailable cleanup configuration.
- The service is local-first and not a proxy; access-restricted pages must be filtered or failed clearly, not bypassed.

### Integration Points

- Crawl work should start from Phase 2's reranked `crawlCandidates`, not raw SearXNG results.
- Cleanup/noise reduction should run after crawl output is available and before final `results[]` assembly.
- Final response assembly should preserve source URLs and enough ranking/crawl/cleanup metadata for debugging without bloating normal result entries.
- Docker Compose and `.env.example` already anticipate crawl4ai and noise-reduction settings that can be promoted from future placeholders to active Phase 3 configuration.

</code_context>

<specifics>
## Specific Ideas

- The selected MVP story is: "As a local MCP agent client, I want to call the MCP server and receive n relevant, clean search results, so that I can use web evidence without manually crawling or filtering pages."
- Normal search responses should be agent-friendly evidence packets, not scraped-page archives.
- Debug metadata can expose larger cleaned markdown and candidate-level traces when needed.
- Empty evidence is a valid completed outcome when all candidates fail or are filtered, as long as the response status and metadata make that explicit.

</specifics>

<deferred>
## Deferred Ideas

- Add a separate MCP tool that accepts a URL and returns cleaned crawled content. This is a follow-up capability separate from Phase 3's selected MVP story.

</deferred>

---

*Phase: 3-Crawl, Noise Reduction, and Result Assembly*
*Context gathered: 2026-05-27*
