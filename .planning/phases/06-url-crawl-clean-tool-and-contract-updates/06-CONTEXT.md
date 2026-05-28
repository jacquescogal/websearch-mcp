# Phase 6: URL Crawl-Clean Tool and Contract Updates - Context

**Gathered:** 2026-05-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver a direct MCP URL crawl-clean capability for known source inspection. The phase adds a `crawl_url` tool that accepts one public web URL, crawls it through crawl4ai, cleans dirty page artifacts while preserving mostly full page text, returns transparent crawl/cleanup metadata, and updates the MCP contract/docs/prompts so clients can choose correctly among `search`, `semantic_search`, and `crawl_url`.

</domain>

<decisions>
## Implementation Decisions

### Tool Identity
- **D-01:** Register the direct URL tool as `crawl_url`.
- **D-02:** Position `crawl_url` as known-source inspection, not search. It should not run SearXNG or reranking.

### URL Safety Policy
- **D-03:** Accept `https://` and public `http://` URLs.
- **D-04:** Reject malformed URLs, unsupported protocols, local/internal/private targets, obvious non-web targets, and unsafe destinations.
- **D-05:** The tool must preserve the project privacy boundary: it is not a proxy, evasion layer, paywall bypass, CAPTCHA bypass, login bypass, or access-control bypass.

### Output Shape
- **D-06:** Return the main cleaned page body as mostly-full Markdown-like `cleanedText`.
- **D-07:** Cleanup should remove navigation, boilerplate, scripts, ads, duplicate fragments, cookie banners, and irrelevant page chrome while preserving useful page structure such as headings, lists, and links when available.
- **D-08:** The URL tool should return source URL, title, crawl status, HTTP status, duration, cleanup status, filter summary, and `complete` / `partial` / `empty` status metadata.

### Failure Semantics
- **D-09:** If crawl succeeds but cleanup fails, return a structured typed error. Do not return uncleaned raw page text as a successful or partial result.
- **D-10:** Validation, crawl, model, cleanup, and unexpected failures should use the existing typed-error envelope style: `schemaVersion`, `status: "error"`, `errorCode`, `stage`, `retryable`, and `safeMessage`.

### Client Documentation
- **D-11:** Add a strong client decision table to the MCP contract/docs:
  - `semantic_search`: natural-language intent; server generates an optimized SearXNG query.
  - `search`: exact/direct query; optional `intent` affects rerank/cleanup evidence, but query generation is skipped.
  - `crawl_url`: known URL inspection; no search, no rerank, returns mostly-full cleaned page text.

### the agent's Discretion
- The agent may choose the exact internal module layout, schema names, progress stage constants, and test file organization as long as they follow existing local patterns.
- The agent may decide whether URL redirect validation is implemented directly in the MCP server or delegated to a crawl wrapper, provided unsafe final targets cannot be returned as success.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Planning
- `.planning/PROJECT.md` — project value, local-first MCP boundary, SearXNG/crawl4ai/OpenAI constraints, progress reporting, and privacy boundary.
- `.planning/ROADMAP.md` — Phase 6 goal, success criteria, and out-of-scope boundaries.
- `.planning/REQUIREMENTS.md` — URL-01 through URL-07 and CONTRACT-01 through CONTRACT-05.
- `.planning/phases/05-semantic-intent-search/05-CONTEXT.md` — prior decisions for separate tools, optional `search.intent`, semantic search behavior, typed errors, contract resources, and debug metadata boundaries.
- `.planning/phases/05-semantic-intent-search/05-SECURITY.md` — accepted security posture and prior threat mitigations that Phase 6 should preserve.

### Existing Code
- `src/mcp/server.ts` — MCP server registration point for tools, resources, prompts, and fallback contract behavior.
- `src/mcp/tools/search.ts` — existing tool registration, output envelope, progress, logging, and typed-error handling pattern.
- `src/mcp/tools/semantic-search.ts` — semantic tool registration and query-generation stage pattern.
- `src/mcp/tools/search-contract.ts` — existing search output schema style.
- `src/mcp/tools/contract.ts` — contract fallback tool that must document all exposed tools.
- `src/mcp/resources.ts` — MCP resources/list and resources/read contract surface.
- `src/mcp/prompts.ts` — MCP prompt templates and prompt list/get surface.
- `src/mcp/progress.ts` — ordered progress token implementation.
- `src/mcp/errors.ts` — typed MCP error classification.
- `src/mcp/logging.ts` — redaction-safe structured lifecycle logs.
- `src/search/crawl4ai-client.ts` — crawl4ai HTTP client, response normalization, status extraction, and crawl failure classification.
- `src/search/cleanup.ts` — current OpenAI cleanup executor, structured output validation, and cleanup failure classes.
- `src/search/pipeline.ts` — existing search pipeline assembly, crawl retry behavior, best-effort cleanup behavior, and metadata counts.
- `src/search/types.ts` — search/crawl/cleanup response types and status conventions.
- `src/prompts/cleanup.ts` — current cleanup prompt that may need a URL-specific full-page cleaning variant.

### Verification
- `test/search-tool.test.ts` — tool registration and structured tool response tests.
- `test/semantic-search-tool.test.ts` — recent semantic tool test patterns.
- `test/crawl4ai-client.test.ts` — crawl client response/failure coverage.
- `test/cleanup.test.ts` — cleanup model and invariant coverage.
- `test/mcp-contract-tool.test.ts` — fallback contract coverage.
- `test/mcp-resources.test.ts` — resources/list and resources/read coverage.
- `test/mcp-prompts.test.ts` — prompts/list and prompts/get coverage.
- `test/mcp-errors.test.ts` — typed error coverage.
- `test/mcp-logging.test.ts` — structured log coverage.
- `scripts/smoke-mcp.ts` — smoke test harness for MCP calls and progress/error checks.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `crawlWithCrawl4ai(config, candidate)` can be reused by adapting a single URL into a `CrawlCandidate`-like input.
- `classifyCrawlFailure` already maps timeout, HTTP, invalid response, network, restricted, and unknown crawl failures.
- `toMcpSearchError` and the error envelope pattern can be extended for URL validation and URL cleanup failures.
- `createSearchProgressReporter` provides the existing ordered progress token pattern; Phase 6 should either extend it or add a matching URL-specific reporter.
- `createSearchLifecycleLogger` provides the redaction-safe lifecycle log shape; Phase 6 should add a URL-safe equivalent that hashes URLs instead of logging raw URLs.

### Established Patterns
- MCP tool results return both `structuredContent` and JSON text content.
- Tool-level failures return structured typed error content with `isError: true` rather than throwing raw exceptions to the client.
- Normal metadata is transparent, while raw crawl/debug content stays behind debug-only metadata.
- Existing cleanup is model-backed and schema-validated. Invariant errors are non-retryable; model errors are retryable.
- Search cleanup is best-effort and can produce `empty`; Phase 6 differs where cleanup failure after a successful crawl must return a typed error and no raw page text.

### Integration Points
- Register `crawl_url` alongside `search` and `semantic_search` in `src/mcp/server.ts`.
- Add a URL-specific input schema, output schema, progress stages, logs, and typed errors.
- Update `contract`, resources, prompts, README or equivalent docs, and smoke/test coverage to expose all v1.1 tools.
- Consider a URL-specific cleanup prompt/schema so the model cleans artifacts without summarizing into search evidence snippets.

</code_context>

<specifics>
## Specific Ideas

- `crawl_url` should be the tool name.
- Main content field should be `cleanedText`.
- `cleanedText` should be mostly-full Markdown-like text, not a concise search summary.
- Documentation should include a decision table that explains when clients should use `semantic_search`, `search`, or `crawl_url`.

</specifics>

<deferred>
## Deferred Ideas

- Batch URL crawling remains out of scope for this phase.
- Structured field extraction from a URL remains out of scope for this phase.
- Multiple output variants such as markdown/plain text/structured JSON remain out of scope beyond the chosen Markdown-like `cleanedText`.

</deferred>

---

*Phase: 6-URL Crawl-Clean Tool and Contract Updates*
*Context gathered: 2026-05-28*
