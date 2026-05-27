# Phase 2: Safe Search, Reranking, and Local Privacy Rotation - Context

**Gathered:** 2026-05-27
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase replaces the deterministic search stub with real SearXNG search, enforces strict safe search, reranks raw search results with the configured OpenAI model before any crawl candidates are selected, and adds local privacy rotation controls.

Phase 2 does not implement crawl4ai page crawling, post-crawl noise reduction, final cleaned result assembly, progress-token documentation resources, prompt-template resources, broad observability, or full typed error taxonomy. Those remain assigned to later roadmap phases.

</domain>

<decisions>
## Implementation Decisions

### Safe-Search Enforcement

- **D-01:** SearXNG safe search must be hard-forced to `safesearch=2` on every search request in Phase 2. Do not allow clients, request parameters, or weaker configuration to downgrade this behavior.
- **D-02:** Existing `n` behavior carries forward: default final result count is `5`, configurable maximum remains capped at `20`, and requests above the configured maximum must not expand work beyond the cap.

### Reranking Metadata

- **D-03:** Phase 2 should expose full reranking metadata for debugging. This includes enough selected and rejected candidate metadata to explain ordering, not just final numeric scores.
- **D-04:** Reranking must happen before crawl candidate selection. Results outside the reranked top candidate set should not be handed to later crawl work.

### OpenAI Failure Behavior

- **D-05:** If the configured OpenAI reranker model, API key, or model call is unavailable, Phase 2 search should fail clearly. Do not silently fall back to deterministic ranking for local development.
- **D-06:** Test doubles or mocks may be used inside automated tests, but the runtime behavior should not pretend reranking succeeded when the model layer is unavailable.

### Local Privacy Rotation

- **D-07:** Phase 2 local privacy rotation should rotate on a fixed one-hour interval.
- **D-08:** The rotation is local-first and safety-bounded. It must not be framed or implemented as proxying, evasion, bypassing access controls, paywalls, CAPTCHAs, or site restrictions.
- **D-09:** Planning should choose concrete local state affected by the one-hour rotation in sympathy with existing configuration and requirements, while staying within the one-hour fixed-interval decision. The roadmap examples include session identifiers, cookies, user agent selection, cache state, and timing within configured safety limits.

### the agent's Discretion

The agent may choose module boundaries, SearXNG client implementation details, OpenAI SDK/wrapper shape, exact metadata field names, timeout handling, and test fixture structure during planning, as long as the decisions above and project requirements are preserved.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Scope

- `.planning/PROJECT.md` — Product framing, core value, constraints, privacy boundary, pipeline intent, and Phase 1 current state.
- `.planning/REQUIREMENTS.md` — v1 requirements and Phase 2 traceability for SRCH, RANK, and PRIV requirements.
- `.planning/ROADMAP.md` — Phase 2 goal, success criteria, and phase boundary.
- `.planning/STATE.md` — Current workflow state and Phase 2 status.
- `AGENTS.md` — Repository instructions, GSD workflow constraints, and project guidance.

### Prior Phase Context

- `.planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md` — Locked Phase 1 decisions: Streamable HTTP primary transport, generic MCP service framing, no Codex-specific server contract, Docker/local runtime expectations, and deferral of real search/ranking/crawling to later phases.

### Implementation Surfaces

- `src/config.ts` — Current runtime configuration pattern, default/max result handling, hard cap enforcement, and environment parsing style.
- `src/mcp/tools/search.ts` — Current deterministic `search` tool, input schema, structured response shape, and registration pattern to replace/extend in Phase 2.
- `src/mcp/progress.ts` — Existing `SEARCH_START` progress helper that Phase 2 must preserve while later progress lifecycle work remains Phase 4 scope.
- `.env.example` — Existing documented future environment variables for SearXNG, OpenAI reranking, timeouts, concurrency, and pipeline limits.
- `docker-compose.yml` — Existing Docker Compose service boundary where SearXNG service integration may need to connect.

No external specs were referenced during discussion.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- `loadConfig` in `src/config.ts` already centralizes environment parsing and enforces the `WEBSEARCH_MAX_RESULTS` hard cap of `20`.
- `createSearchInputSchema` in `src/mcp/tools/search.ts` already validates and defaults `query` and `n`; Phase 2 should preserve this contract while replacing deterministic results with real search and reranking.
- `notifySearchStart` in `src/mcp/progress.ts` already emits `SEARCH_START` when an MCP progress token is present.
- The test suite in `test/search-tool.test.ts` already covers blank query rejection, `n` defaulting, max-result rejection, structured output, and progress emission.

### Established Patterns

- Node.js 24, TypeScript ESM, `node:test`, `zod`, Express 5, and `@modelcontextprotocol/sdk` are the established stack.
- The MCP server is created per request in `src/http.ts` and registers tools through `createWebsearchMcpServer`.
- Structured tool responses return both text JSON and `structuredContent`.
- Configuration uses environment variables with explicit validation and clear startup errors.
- The Docker runtime currently has only the `mcp-server` service; `.env.example` already anticipates future SearXNG/OpenAI variables.

### Integration Points

- SearXNG search should connect behind the existing `search` MCP tool.
- Reranking should run after raw SearXNG results are fetched and before crawl candidate selection.
- One-hour privacy rotation state should connect to SearXNG/crawler-facing local request state without changing the Phase 1 Streamable HTTP transport decision.
- OpenAI reranker configuration should flow through the existing config-loading pattern.

</code_context>

<specifics>
## Specific Ideas

- Safe search is strict: always send `safesearch=2`.
- Reranking debug output should include full selected/rejected metadata.
- Missing OpenAI reranker configuration or failed reranker calls should fail clearly at runtime.
- Privacy rotation is interval-based: rotate local privacy state every hour.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 2-Safe Search, Reranking, and Local Privacy Rotation*
*Context gathered: 2026-05-27*
