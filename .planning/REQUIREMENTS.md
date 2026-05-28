# Requirements: Websearch MCP

**Defined:** 2026-05-27
**Core Value:** Return the most relevant, low-noise web evidence to MCP clients with transparent progress updates and reproducible local operation.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### MCP Interface

- [x] **MCP-01**: MCP client can call a search tool with a query and optional result count.
- [x] **MCP-02**: MCP client can receive structured search results with title, URL, snippet, cleaned content, ranking metadata, and crawl status.
- [x] **MCP-03**: MCP client can read an MCP resource that documents progress token enums, meanings, and expected ordering.
- [x] **MCP-04**: MCP client can read prompt template resources for reranking and noise reduction.
- [x] **MCP-05**: MCP client receives typed errors when search, ranking, crawling, or cleanup fails.

### Local Runtime

- [x] **RUN-01**: Developer can start the MCP server and required local services with Docker Compose.
- [x] **RUN-02**: Developer can configure SearXNG URL, crawl settings, OpenAI model IDs, API keys, result limits, timeouts, and concurrency through environment variables.
- [x] **RUN-03**: Developer can run the server locally without a hosted SaaS dependency beyond configured upstream APIs.
- [x] **RUN-04**: Developer can connect Codex or another local MCP client to the running server using documented configuration.

### Search

- [x] **SRCH-01**: Server queries SearXNG for web search results.
- [x] **SRCH-02**: Server enforces `safesearch=2` for SearXNG search requests by default.
- [x] **SRCH-03**: Server defaults to `n=5` final results when the client does not specify a count.
- [x] **SRCH-04**: Server allows clients to request a custom result count up to the configured maximum.
- [x] **SRCH-05**: Server rejects or clamps requested result counts above the configured maximum of 20 for v1.

### Ranking

- [x] **RANK-01**: Server reranks raw SearXNG results before any page scraping occurs.
- [x] **RANK-02**: Server uses a configurable OpenAI GPT-5.4 mini-class model for reranking decisions.
- [x] **RANK-03**: Server returns ranking rationale or score metadata sufficient for debugging result order.
- [x] **RANK-04**: Server avoids crawling results that fall outside the reranked top candidate set.

### Crawling

- [x] **CRAWL-01**: Server passes only reranked top candidates to crawl4ai.
- [x] **CRAWL-02**: Server captures successful crawl output, failed crawl status, URL, HTTP metadata where available, and extraction timing.
- [x] **CRAWL-03**: Server applies crawl timeouts and bounded concurrency.
- [x] **CRAWL-04**: Server returns partial results when some crawls fail but enough usable results remain.

### Noise Reduction

- [x] **NOISE-01**: Server removes duplicate, irrelevant, unsafe, boilerplate-heavy, or low-information results before final response.
- [x] **NOISE-02**: Server uses a configurable OpenAI GPT-5.4 mini-class model for noise-removal decisions.
- [x] **NOISE-03**: Server preserves citations and source URLs for retained content.
- [x] **NOISE-04**: Server reports which results were filtered and why in debug metadata when enabled.

### Progress

- [x] **PROG-01**: Server emits a `SEARCH_START` progress token before querying SearXNG.
- [x] **PROG-02**: Server emits progress tokens for search completion, reranking, crawling, noise reduction, final completion, and failures.
- [x] **PROG-03**: Progress tokens use a stable enum suitable for MCP clients that stream status to UI layers through SSE or equivalent mechanisms.
- [x] **PROG-04**: Progress payloads include enough context for clients to display current stage, item counts, and failures without parsing freeform text.

### Privacy and Safety

- [x] **PRIV-01**: Server supports local rotation of SearXNG and crawler session identifiers.
- [x] **PRIV-02**: Server supports local rotation or reset of cookies, user agents, cache state, and request timing within safe operational bounds.
- [x] **PRIV-03**: Server documents that it is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions.
- [x] **PRIV-04**: Server respects configured rate limits and fails clearly when privacy rotation cannot complete.

### Performance and Observability

- [x] **PERF-01**: Server enforces configurable timeouts for search, ranking, crawl, and cleanup stages.
- [x] **PERF-02**: Server bounds model calls and crawl work by ranking before crawling and capping final result count.
- [x] **PERF-03**: Server records structured logs for request lifecycle, durations, stage failures, and filtered result counts.
- [x] **PERF-04**: Server includes automated tests or local verification scripts for the main happy path and key failure paths.

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Egress Integrations

- **EGRESS-01**: Server can integrate with user-provided VPN, proxy, or Tor egress providers through a documented plugin boundary.
- **EGRESS-02**: Server can expose egress health checks and rotation status when an external provider is configured.

### Advanced Retrieval

- **ADV-01**: Server can perform multi-query expansion for ambiguous searches.
- **ADV-02**: Server can cache cleaned crawl results with configurable invalidation.
- **ADV-03**: Server can support domain allowlists, blocklists, and source quality profiles per client.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| General-purpose proxy behavior | The project is an MCP search and scraping service, not a tunneling service. |
| Built-in third-party proxy, VPN, or Tor orchestration in v1 | v1 privacy rotation is local-only to reduce complexity and avoid abuse-oriented infrastructure. |
| Bypassing paywalls, CAPTCHAs, authentication, or site access controls | The server should fail clearly instead of circumventing restrictions. |
| Unlimited result counts or unbounded crawling | Local performance and upstream service cost require strict caps. |
| Hosted SaaS control plane | v1 targets local development and local project usage. |
| Browser search UI | Clients may build UIs from progress tokens, but this project ships the MCP server. |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| MCP-01 | Phase 1 | Complete |
| MCP-02 | Phase 4 | Complete |
| MCP-03 | Phase 4 | Complete |
| MCP-04 | Phase 4 | Complete |
| MCP-05 | Phase 4 | Complete |
| RUN-01 | Phase 1 | Complete |
| RUN-02 | Phase 1 | Complete |
| RUN-03 | Phase 1 | Complete |
| RUN-04 | Phase 1 | Complete |
| SRCH-01 | Phase 2 | Complete |
| SRCH-02 | Phase 2 | Complete |
| SRCH-03 | Phase 2 | Complete |
| SRCH-04 | Phase 2 | Complete |
| SRCH-05 | Phase 2 | Complete |
| RANK-01 | Phase 2 | Complete |
| RANK-02 | Phase 2 | Complete |
| RANK-03 | Phase 2 | Complete |
| RANK-04 | Phase 2 | Complete |
| CRAWL-01 | Phase 3 | Complete |
| CRAWL-02 | Phase 3 | Complete |
| CRAWL-03 | Phase 3 | Complete |
| CRAWL-04 | Phase 3 | Complete |
| NOISE-01 | Phase 3 | Complete |
| NOISE-02 | Phase 3 | Complete |
| NOISE-03 | Phase 3 | Complete |
| NOISE-04 | Phase 3 | Complete |
| PROG-01 | Phase 1 | Complete |
| PROG-02 | Phase 4 | Complete |
| PROG-03 | Phase 4 | Complete |
| PROG-04 | Phase 4 | Complete |
| PRIV-01 | Phase 2 | Complete |
| PRIV-02 | Phase 2 | Complete |
| PRIV-03 | Phase 4 | Complete |
| PRIV-04 | Phase 2 | Complete |
| PERF-01 | Phase 3 | Complete |
| PERF-02 | Phase 3 | Complete |
| PERF-03 | Phase 4 | Complete |
| PERF-04 | Phase 4 | Complete |
| EGRESS-01 | v2 | Deferred |
| EGRESS-02 | v2 | Deferred |
| ADV-01 | v2 | Deferred |
| ADV-02 | v2 | Deferred |
| ADV-03 | v2 | Deferred |

**Coverage:**
- v1 requirements: 38 total
- Mapped to phases: 38
- Unmapped: 0

---
*Requirements defined: 2026-05-27*
*Last updated: 2026-05-28 after Phase 4 gap closure*
