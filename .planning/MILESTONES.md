# Milestones

## v1.1 Semantic Search and URL Extraction (Shipped: 2026-05-28)

**Phases completed:** 2 phases, 7 plans, 6 tasks
**Audit outcome:** Completed by explicit user approval without a separate `v1.1-MILESTONE-AUDIT.md`; open-artifact audit was clear and requirements were checked complete.

**Key accomplishments:**

- OpenAI structured semantic query generation with selected-query metadata, safe prompt constraints, and typed MCP-safe failures
- Classic search can keep a caller-supplied query fixed while using optional intent for ranking, cleanup, snippets, and evidence metadata
- `semantic_search` MCP tool with `QUERY_GENERATED` progress, safe lifecycle logging, typed query-generation errors, and generated-query metadata
- Contract, resource, prompt, README, and smoke coverage explaining when clients should choose classic `search`, `semantic_search`, or `crawl_url`
- `crawl_url` MCP tool with public HTTP(S) URL validation, isolated crawl4ai crawl execution, URL-specific cleanup, progress tokens, typed errors, and redaction-safe logs

---

## v1.0 MVP (Shipped: 2026-05-28)

**Phases completed:** 4 phases, 13 plans, 40 tasks
**Audit outcome:** Completed by explicit user approval with accepted governance gaps.
**Known deferred items at close:** 1 resolved UAT artifact item and 2 accepted verification artifact gaps. See `.planning/STATE.md`.

**Key accomplishments:**

- Streamable HTTP MCP runtime with deterministic search, SEARCH_START progress, and SDK smoke verification
- Dockerized Streamable HTTP MCP runtime with localhost binding, env contract, and container smoke verification
- SearXNG-backed MCP search with strict safe-search request policy, preserved result-count limits, and Docker-local JSON search service
- OpenAI Responses API reranking with Zod Structured Outputs, strict invariant validation, full ranking metadata, and selected-only crawl candidates
- Hourly local privacy rotation with SearXNG request-state integration, pre-outbound rate limiting, and explicit non-proxy boundary documentation
- Bounded crawl4ai-backed crawl stage after reranking with structured crawl metadata and local Compose service wiring
- OpenAI structured cleanup turns crawled candidates into concise evidence results with filter summaries and debug-only traces
- Clean search now returns bounded complete, partial, or empty responses with explicit crawl and cleanup counts
- v1 search output schema with ordered MCP progress notifications and safe typed JSON-RPC failures
- Static websearch resources and active rerank/cleanup prompt contracts for MCP clients
- Redaction-safe lifecycle logging with full MCP contract smoke verification
- Tool-visible contract discovery and deterministic typed-error smoke for common MCP clients
- Retryable cleanup failures now preserve the normal search contract

---
