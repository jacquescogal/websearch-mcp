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

## Cross-Milestone Trends

### Process Evolution

| Milestone | Tasks | Phases | Key Change |
|-----------|-------|--------|------------|
| v1.0 | 40 | 4 | Established the local MCP runtime, search/crawl/cleanup pipeline, and integration contract. |

### Cumulative Quality

| Milestone | Tests | Coverage | Notes |
|-----------|-------|----------|-------|
| v1.0 | Unit, integration, and MCP smoke coverage | Focused on contract and failure paths | Manual UAT found additional cleanup and client-discovery gaps. |

### Top Lessons

1. Client compatibility needs both canonical MCP surfaces and pragmatic fallback tools.
2. Live-service integration work benefits from deterministic smoke modes for failure-path testing.
