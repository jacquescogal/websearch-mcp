# Requirements: Websearch MCP v1.1

**Defined:** 2026-05-28
**Core Value:** Return the most relevant, low-noise web evidence to MCP clients with transparent progress updates and reproducible local operation.

## v1.1 Requirements

### Semantic Search

- [x] **SEM-01**: MCP client can call a semantic search tool with a natural-language intent and optional result count.
- [x] **SEM-02**: Semantic search uses an OpenAI model to transform the natural-language intent into an optimized SearXNG query.
- [x] **SEM-03**: Semantic query generation preserves safe-search requirements, result-count limits, privacy rotation, and rate-limit behavior from the existing search pipeline.
- [x] **SEM-04**: Semantic search response metadata includes the original intent, generated query, model used, and enough rationale to debug query construction.
- [x] **SEM-05**: If semantic query generation fails with a retryable model error, the tool returns a typed retryable error rather than silently falling back to an unoptimized query.

### Intent-Aware Evidence

- [x] **INTENT-01**: Semantic search passes the original natural-language intent through reranking, crawling, cleanup, snippet creation, and evidence extraction.
- [x] **INTENT-02**: Cleanup for semantic search summarizes or extracts information that answers the user's original intent rather than producing generic page summaries.
- [x] **INTENT-03**: Semantic search results preserve citations, source URLs, rank metadata, crawl metadata, cleanup filter metadata, and partial/empty status semantics.
- [x] **INTENT-04**: Semantic search filters or annotates results that are relevant to the generated query but do not satisfy the original intent.

### URL Crawl-Clean

- [x] **URL-01**: MCP client can call a URL crawl-clean tool with a single URL.
- [x] **URL-02**: URL crawl-clean validates URL input and rejects unsupported protocols, malformed URLs, unsafe local/internal addresses, and obviously non-web targets.
- [x] **URL-03**: URL crawl-clean fetches the provided URL through crawl4ai using bounded timeouts, concurrency limits, and retry behavior consistent with the existing crawl pipeline.
- [x] **URL-04**: URL crawl-clean removes dirty artifacts such as navigation, boilerplate, ads, scripts, duplicate fragments, cookie banners, and irrelevant page chrome.
- [x] **URL-05**: URL crawl-clean returns mostly full cleaned page text rather than search-style concise summaries.
- [x] **URL-06**: URL crawl-clean response metadata includes source URL, title when available, crawl status, HTTP status when available, duration, cleanup status, and filter summary.
- [x] **URL-07**: URL crawl-clean supports complete, partial, empty, and typed-error outcomes without returning uncleaned raw page text as a success result.

### MCP Contract and Verification

- [x] **CONTRACT-01**: MCP resources, prompt resources, and the tool-visible contract fallback document the semantic search and URL crawl-clean tools.
- [x] **CONTRACT-02**: Both new tools emit ordered structured progress tokens that fit the existing progress lifecycle model.
- [x] **CONTRACT-03**: Both new tools use structured typed errors for configuration, model, search, crawl, cleanup, validation, and safety failures.
- [x] **CONTRACT-04**: Structured logs for both new tools remain redaction-safe and include request IDs, stages, durations, counts, and retryable error metadata.
- [x] **CONTRACT-05**: Automated tests or smoke scripts verify the semantic search happy path, semantic query model failure, URL crawl-clean happy path, URL validation failure, and URL crawl/cleanup failure behavior.

## Future Requirements

### Advanced Semantic Search

- **FSEM-01**: Client can request different semantic modes such as exploratory search, factual lookup, comparison, or extraction.
- **FSEM-02**: Client can inspect multiple generated query candidates before execution.
- **FSEM-03**: Semantic search can run multiple query variants and merge evidence across them.

### Advanced URL Extraction

- **FURL-01**: Client can provide an extraction schema for structured fields from a crawled URL.
- **FURL-02**: Client can crawl and clean multiple URLs in a single batch request.
- **FURL-03**: URL crawl-clean can produce markdown, plain text, and structured JSON variants.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Multi-query semantic search fanout | Adds cost, deduplication complexity, and ranking merge behavior beyond the two requested v1.1 features. |
| Batch URL crawling | Single-URL tool is the requested capability and keeps resource limits straightforward. |
| User-controlled prompt editing through tool inputs | Prompt resources can document templates, but direct prompt injection into runtime tools increases safety and reliability risk. |
| Circumventing paywalls, CAPTCHAs, login walls, robots restrictions, or access controls | The project remains a local MCP evidence service, not a bypass or evasion system. |
| Returning raw uncleaned page HTML as a success path | The requested URL tool returns cleaned page text; raw debug traces should remain guarded or debug-only. |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| SEM-01 | Phase 5 | Complete |
| SEM-02 | Phase 5 | Complete |
| SEM-03 | Phase 5 | Complete |
| SEM-04 | Phase 5 | Complete |
| SEM-05 | Phase 5 | Complete |
| INTENT-01 | Phase 5 | Complete |
| INTENT-02 | Phase 5 | Complete |
| INTENT-03 | Phase 5 | Complete |
| INTENT-04 | Phase 5 | Complete |
| URL-01 | Phase 6 | Complete |
| URL-02 | Phase 6 | Complete |
| URL-03 | Phase 6 | Complete |
| URL-04 | Phase 6 | Complete |
| URL-05 | Phase 6 | Complete |
| URL-06 | Phase 6 | Complete |
| URL-07 | Phase 6 | Complete |
| CONTRACT-01 | Phase 6 | Complete |
| CONTRACT-02 | Phase 6 | Complete |
| CONTRACT-03 | Phase 6 | Complete |
| CONTRACT-04 | Phase 6 | Complete |
| CONTRACT-05 | Phase 6 | Complete |

**Coverage:**
- v1.1 requirements: 21 total
- Mapped to phases: 21
- Unmapped: 0

---
*Requirements defined: 2026-05-28*
*Last updated: 2026-05-28 after v1.1 milestone definition*
