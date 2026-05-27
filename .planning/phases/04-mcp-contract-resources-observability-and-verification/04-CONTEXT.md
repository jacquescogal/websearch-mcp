# Phase 4: MCP Contract, Resources, Observability, and Verification - Context

**Gathered:** 2026-05-28
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase hardens the MCP-facing contract around the completed search pipeline. It should expose the final `search` result contract, a stable progress-token lifecycle, MCP resources for progress documentation and active prompt contracts, typed client errors, structured local logs, and verification that covers the tool, resources, prompts, progress, and representative failures.

Phase 4 does not add new retrieval capabilities, a separate URL crawl tool, cache/source-quality profiles, external egress providers, a browser UI, or stdio transport. It documents and verifies the v1 MCP server behavior that Phases 1 through 3 built.

</domain>

<decisions>
## Implementation Decisions

### Progress Token Lifecycle

- **D-01:** Progress should use major stage transitions plus aggregate counts. Do not emit per-page crawl progress by default.
- **D-02:** Progress metadata should include useful counts such as searched, selected, crawled, failed, retained, filtered, requested, and returned where available.
- **D-03:** Failure progress should use one final `SEARCH_FAILED` token with `stage`, stable typed `errorCode`, `retryable`, and safe message metadata.
- **D-04:** Final successful completion should always emit `SEARCH_COMPLETE` for `complete`, `partial`, and `empty` search outcomes. `partial` and `empty` are valid completed outcomes, not failure tokens.
- **D-05:** Numeric MCP progress fields should use a coarse fixed sequence. Put detailed progress data in `_meta` rather than changing totals dynamically during a request.

### MCP Resources And Prompts

- **D-06:** MCP resource URIs should use the `websearch://` scheme, for example `websearch://progress`, `websearch://prompts/rerank`, and `websearch://prompts/cleanup`.
- **D-07:** Prompt resources should expose active runtime prompt contracts only: rerank and cleanup.
- **D-08:** Prompt resources should include the developer instructions plus schema notes, expected model config env var, and local validation constraints.
- **D-09:** Resource payloads should be JSON objects with Markdown text inside fields when human-readable descriptions or prompt text are needed.
- **D-10:** Do not expose future search or crawl prompt resources unless they map to active runtime model prompts.

### Search Contract And Typed Errors

- **D-11:** Phase 4 may perform small search response schema cleanup before declaring the v1 contract stable.
- **D-12:** Acceptable schema cleanup is additive changes plus limited renaming of unclear metadata fields. Full restructuring is out of scope unless planning finds a blocking contract issue.
- **D-13:** Typed MCP errors should use JSON-RPC errors with structured `data`, including `errorCode`, `stage`, `retryable`, and `safeMessage`.
- **D-14:** Client-facing error messages should stay safe and stable: include the stage and stable code, but do not include raw upstream messages by default.
- **D-15:** Partial crawl/cleanup failures should remain normal completed search results when the pipeline returns `partial` or `empty` with metadata. They should not become typed MCP errors unless the pipeline itself cannot execute.

### Structured Logs And Verification

- **D-16:** Structured logs should include request lifecycle events, request ID, stage, status, duration, query hash, requested/returned counts, stage durations, crawl failures, and cleanup filtered counts.
- **D-17:** Logs must not include raw page content, cleaned excerpts, or raw query text. Use a query hash instead of logging the query.
- **D-18:** URLs and snippets may remain available for local debugging unless planning identifies a specific risk, but raw content and query text are excluded.
- **D-19:** Phase 4 smoke verification should call `search`, list/read MCP resources, list/get prompts, and verify progress events.
- **D-20:** Phase 4 should include one deterministic typed-error smoke path in addition to unit fixtures for the broader error matrix.

### the agent's Discretion

The agent may choose exact enum names beyond the locked `SEARCH_COMPLETE` and `SEARCH_FAILED`, exact resource JSON field names, module boundaries for resources/prompts/logging/errors, request ID format, hash algorithm for query hashes, and test fixture structure, as long as the decisions above and Phase 4 requirements are preserved.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Scope

- `.planning/PROJECT.md` — Product framing, core value, local-first privacy boundary, and intended request pipeline.
- `.planning/REQUIREMENTS.md` — Phase 4 requirements for MCP contract, progress, resources, typed errors, privacy documentation, logs, and verification.
- `.planning/ROADMAP.md` — Phase 4 goal, success criteria, and boundary.
- `.planning/STATE.md` — Current workflow state and Phase 4 status.
- `AGENTS.md` — Repository instructions and GSD workflow constraints.

### Prior Phase Context

- `.planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md` — Locked Streamable HTTP and generic MCP service decisions.
- `.planning/phases/02-safe-search-reranking-and-local-privacy-rotation/02-CONTEXT.md` — Locked safe search, reranking metadata, fail-closed reranker behavior, and local privacy boundary decisions.
- `.planning/phases/03-crawl-noise-reduction-and-result-assembly/03-CONTEXT.md` — Locked clean evidence result shape, fallback behavior, complete/partial/empty semantics, cleanup strictness, and debug metadata decisions.

### Implementation Surfaces

- `src/mcp/server.ts` — Current MCP server registration point for tools and future resources/prompts.
- `src/mcp/tools/search.ts` — Current `search` tool registration, structured response return, and progress start call.
- `src/mcp/progress.ts` — Existing `SEARCH_START` progress helper and enum location.
- `src/search/pipeline.ts` — Current search/rerank/crawl/cleanup orchestration and final response assembly.
- `src/search/types.ts` — Current result, metadata, crawl, cleanup, and status types that Phase 4 may stabilize or lightly clean up.
- `src/prompts/rerank.ts` — Active rerank developer instructions to expose through MCP prompt resources.
- `src/prompts/cleanup.ts` — Active cleanup developer instructions to expose through MCP prompt resources.
- `src/search/rerank-schema.ts` — Structured-output schema notes for rerank prompt resource content.
- `src/search/cleanup-schema.ts` — Structured-output schema notes for cleanup prompt resource content.
- `src/search/reranker.ts` — Existing rerank configuration/model/invariant errors to map into typed MCP errors.
- `src/search/cleanup.ts` — Existing cleanup configuration/model/invariant errors to map into typed MCP errors.
- `src/http.ts` — Current HTTP/MCP request boundary and logging/error handling surface.
- `scripts/smoke-mcp.ts` — Existing smoke client to extend for progress, resources, prompts, and one typed error path.
- `test/search-tool.test.ts` — Current tool-level tests for progress and structured content.

No external specs were referenced during discussion.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- `ProgressStage` and `notifySearchStart` in `src/mcp/progress.ts` provide the starting point for a broader progress lifecycle helper.
- `registerSearchTool` in `src/mcp/tools/search.ts` is the current boundary for converting pipeline responses into MCP `content` and `structuredContent`.
- `createWebsearchMcpServer` in `src/mcp/server.ts` is the registration point for adding resources and prompts alongside the search tool.
- `SearchPipelineResponse` and related metadata types in `src/search/types.ts` define the current response contract that Phase 4 may lightly clean and then stabilize.
- Existing OpenAI prompt modules and Zod schemas give the source material for `websearch://prompts/rerank` and `websearch://prompts/cleanup`.
- `scripts/smoke-mcp.ts` already connects to `/mcp`, lists tools, calls `search`, checks structured output, and observes progress.

### Established Patterns

- Runtime code is TypeScript ESM with small typed modules under `src/mcp`, `src/search`, and `src/prompts`.
- Tests use `node:test` with dependency injection around pipeline and tool boundaries.
- MCP tool responses return both JSON text content and `structuredContent`.
- OpenAI runtime failures currently fail clearly through custom error classes instead of silently falling back.
- Phase 3 treats `complete`, `partial`, and `empty` as normal completed response statuses.

### Integration Points

- Progress events need to flow from the pipeline stages through the MCP tool callback while preserving the existing no-progress-token no-op behavior.
- Typed errors need to map existing search, rerank, crawl, cleanup, config, and safety failures into JSON-RPC errors with safe structured data.
- Resource and prompt registration should live near MCP server setup, not inside search pipeline logic.
- Structured logs should sit at stage boundaries without logging raw query text, page content, or cleaned excerpts.

</code_context>

<specifics>
## Specific Ideas

- Use `websearch://progress` for the progress enum/order resource.
- Use `websearch://prompts/rerank` and `websearch://prompts/cleanup` for active prompt contract resources.
- Use a fixed coarse progress sequence with aggregate `_meta` counts rather than dynamic totals or per-page crawl events.
- Include one deterministic typed-error MCP smoke path so clients can verify the error contract, not only the happy path.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 4-MCP Contract, Resources, Observability, and Verification*
*Context gathered: 2026-05-28*
