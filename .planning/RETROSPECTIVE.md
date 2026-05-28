# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 - MVP

**Shipped:** 2026-05-28
**Phases:** 4 | **Plans:** 13 | **Tasks:** 40

### What Was Built

- Local-first Streamable HTTP MCP server with Docker Compose launch, `/healthz`, `/mcp`, and smoke verification.
- SearXNG search with hard-forced safe search, OpenAI reranking, crawl4ai crawling, OpenAI cleanup, and bounded final result assembly.
- MCP integration contract with progress docs, prompt resources, typed errors, redaction-safe logs, smoke tests, and a tool-visible contract fallback.

### What Worked

- Ranking before crawling kept crawl work bounded and made result quality debuggable through selected/rejected metadata.
- Tool-visible contract discovery fixed client environments that expose tools but hide resources and prompts.
- Degrading retryable cleanup model failures into metadata preserved the normal search contract instead of failing otherwise useful requests.

### What Was Inefficient

- Several important runtime issues surfaced during manual UAT rather than earlier automated coverage.
- Phase 03 and Phase 04 verification artifacts were not created during execution and had to be accepted as closeout governance debt.
- The crawl4ai service introduced operational noise around local disk pressure and backend HTTP errors that should be easier to diagnose in future milestones.

### Patterns Established

- Keep MCP error payloads typed in both `structuredContent` and JSON text so clients with weaker tool-call handling still receive stable errors.
- Expose core integration contracts through both native MCP resources/prompts and a plain tool fallback.
- Track clean, partial, empty, and typed-error outcomes explicitly instead of overloading failures.

### Key Lessons

1. Verification artifacts should be generated immediately after UAT passes, not delayed until milestone closeout.
2. Cleanup and crawl failures need graceful degradation paths whenever the system can still return honest metadata.
3. Docker-local services need smoke checks that detect stale images, missing rebuilds, disk pressure, and backend readiness.

### Cost Observations

- Model mix: OpenAI GPT-5.4 mini-class models for reranking and cleanup.
- Sessions: multiple short GSD execution and verification loops.
- Notable: The largest cost driver was repeated manual validation against live local services.

---

## Milestone: v1.1 - Semantic Search and URL Extraction

**Shipped:** 2026-05-28
**Phases:** 2 | **Plans:** 7 | **Tasks:** 6

### What Was Built

- `semantic_search` MCP tool that turns natural-language intent into an optimized SearXNG query while preserving the original intent through ranking, crawl, cleanup, snippets, and evidence.
- Optional `intent` support for classic `search`, allowing fixed-query searches to use answer-oriented reranking and cleanup without query generation.
- `crawl_url` MCP tool for known-source URL extraction with public URL validation, crawl4ai crawling, URL-specific cleanup, mostly full cleaned text, progress tokens, typed errors, logs, and contract documentation.

### What Worked

- Building semantic search as an additive tool kept classic search stable and made client tool choice clearer.
- Adding optional `intent` to classic search reused the same intent-aware pipeline without duplicating the entire search flow.
- Separating `crawl_url` from search avoided accidental SearXNG/rerank behavior for known-source extraction and produced a clearer contract.

### What Was Inefficient

- URL crawl-clean validation depended on live crawl4ai behavior and required manual independent testing to interpret backend 405/500 failures versus real pipeline failures.
- The milestone was closed without a separate milestone audit artifact after explicit user approval, so the archive relies on completed requirements, clean artifact audit, and UAT notes.
- The GSD SDK extracted only two accomplishments automatically from plan summaries; the milestone entry needed manual enrichment to represent Phase 6.

### Patterns Established

- Keep generated-query semantic search and fixed-query classic search as separate tool choices, with optional intent bridging the two.
- Use URL-specific cleanup prompts and response schemas instead of forcing search-style summary behavior onto known-source extraction.
- Document tool-choice guidance through the `contract` tool, resources, prompts, README, and smoke diagnostics.

### Key Lessons

1. MCP clients need explicit tool-choice documentation when two tools look similar but have different query-generation behavior.
2. Known-source URL extraction should preserve page substance and only remove artifacts; search-result summarization is the wrong default for that path.
3. Live-service failures from crawl4ai should be surfaced with enough metadata to distinguish target-site failure, backend failure, and cleanup failure.

### Cost Observations

- Model mix: OpenAI GPT-5.4 mini-class models for query generation, reranking, search cleanup, and URL cleanup.
- Sessions: short GSD execution and verification loops across Phase 5 and Phase 6.
- Notable: Most rework came from validating live crawl/cleanup behavior rather than TypeScript implementation.

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Tasks | Phases | Key Change |
|-----------|-------|--------|------------|
| v1.0 | 40 | 4 | Established the local MCP runtime, search/crawl/cleanup pipeline, and integration contract. |
| v1.1 | 6 | 2 | Added semantic intent search, optional classic-search intent, and direct URL crawl-clean extraction. |

### Cumulative Quality

| Milestone | Tests | Coverage | Notes |
|-----------|-------|----------|-------|
| v1.0 | Unit, integration, and MCP smoke coverage | Focused on contract and failure paths | Manual UAT found additional cleanup and client-discovery gaps. |
| v1.1 | Unit, integration, MCP contract, prompt/resource, smoke, and user UAT coverage | Focused on semantic tool choice, intent propagation, URL validation, and cleanup behavior | User skipped remaining tests after targeted Phase 6 verification passed. |

### Top Lessons

1. Client compatibility needs both canonical MCP surfaces and pragmatic fallback tools.
2. Live-service integration work benefits from deterministic smoke modes for failure-path testing.
3. Tool-choice docs matter once the server exposes multiple overlapping evidence paths.
