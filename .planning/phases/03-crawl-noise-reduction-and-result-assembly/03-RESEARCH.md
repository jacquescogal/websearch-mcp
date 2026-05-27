# Phase 03 Research: Crawl, Noise Reduction, and Result Assembly

**Date:** 2026-05-27
**Phase:** 03-crawl-noise-reduction-and-result-assembly
**Status:** Complete

## Research Question

What does the planner need to know to implement Phase 3 well: crawl4ai integration, OpenAI cleanup/noise reduction, result assembly, failure behavior, and evaluation coverage for clean MCP search results?

## Key Findings

### Crawl4AI Integration

- Crawl4AI can be run as a Docker service. The official self-hosting guide documents prebuilt Docker images under `unclecode/crawl4ai`, port `11235`, and Docker Compose support. The docs state the server is available at `http://localhost:11235` when run locally.
- Crawl4AI output should be treated as crawl/extraction input to the local server, not as the final response. The crawler result docs expose `markdown` as a `MarkdownGenerationResult`, with `raw_markdown`, `markdown_with_citations`, `references_markdown`, `fit_markdown`, and `fit_html`.
- The quick start identifies `AsyncWebCrawler`, `BrowserConfig`, `CrawlerRunConfig`, and automatic HTML-to-Markdown conversion. For Phase 3, the TypeScript server should call a local crawl4ai service through HTTP rather than embedding Python SDK code in the Node service.
- crawl4ai supports cleaned HTML and markdown generation, but Phase 3 still needs the OpenAI cleanup model because user decisions require balanced relevance/noise decisions, official-source duplicate preference, and structured filter reasons.

Sources:
- `https://docs.crawl4ai.com/core/self-hosting/`
- `https://docs.crawl4ai.com/core/crawler-result/`
- `https://docs.crawl4ai.com/core/quickstart/`

### OpenAI Cleanup Model Pattern

- Use the same direct OpenAI Responses API pattern already established in Phase 2 reranking: `OpenAI`, `responses.parse`, `zodTextFormat`, and a root `z.object` schema.
- OpenAI official docs describe Structured Outputs as schema-adherent responses and show JavaScript SDK support through Zod. The docs also warn that root schemas must be objects, not root `anyOf`, and all fields must be required. Phase 3 cleanup schemas should avoid root discriminated unions and use nullable fields only when truly needed.
- The cleanup model should not browse or use tools. It receives query, ranking metadata, crawl metadata, and bounded crawled text. It returns retained and filtered candidate decisions; local code validates IDs, caps excerpts, enforces safety restrictions, and assembles final results.

Sources:
- `https://developers.openai.com/api/docs/guides/structured-outputs`
- `.planning/phases/03-crawl-noise-reduction-and-result-assembly/03-AI-SPEC.md`
- `src/search/reranker.ts`
- `src/search/rerank-schema.ts`

### Evaluation and Guardrails

- OpenAI eval docs recommend defining behavior before implementing, running test inputs, then analyzing and iterating. For this phase, CI should start with code-based fixture evals because schema validity, candidate IDs, reason codes, status/count metadata, and restricted-content filtering are deterministic.
- OpenAI graders support string checks, text similarity, score model graders, and Python code execution. Phase 3 can add LLM judge scoring later for grounded excerpt quality, but the MVP should not require hosted eval dashboards to pass.
- The reference dataset should cover happy path, duplicate official-source preference, boilerplate-heavy pages, restricted pages, crawl failures, cleanup failures, partial results, and empty results.

Sources:
- `https://developers.openai.com/api/docs/guides/evals`
- `https://developers.openai.com/api/docs/guides/graders`
- `.planning/phases/03-crawl-noise-reduction-and-result-assembly/03-AI-SPEC.md`

## Implementation Recommendations

1. Add crawl4ai config and service wiring first: `WEBSEARCH_CRAWL4AI_URL`, `WEBSEARCH_CRAWL_TIMEOUT_MS`, `WEBSEARCH_CRAWL_CONCURRENCY`, and `WEBSEARCH_CRAWL_MAX_PAGES`. Validate max pages does not exceed rerank candidate limit.
2. Implement `src/search/crawl4ai-client.ts` as an injectable HTTP client with timeout, normalized result shape, and retry handling. Keep the client tolerant to a small set of likely response shapes by normalizing `markdown`, `markdown.raw_markdown`, `markdown.markdown_with_citations`, `cleaned_html`, HTTP/status fields, and error fields.
3. Extend `src/search/types.ts` before deep pipeline work so plan executors have a shared vocabulary for `CrawlResult`, `CleanupDecision`, `SearchPipelineStatus`, normal result fields, debug metadata, and count summaries.
4. Add `src/search/cleanup-schema.ts`, `src/prompts/cleanup.ts`, and `src/search/cleanup.ts` using the established reranker pattern. Fail globally when `OPENAI_API_KEY` or `WEBSEARCH_OPENAI_NOISE_MODEL` is missing; exclude candidate-level cleanup failures.
5. Assemble normal `results[]` as concise evidence packets. Move full cleaned markdown and candidate-level rejected details into debug metadata behind a config flag or debug path.
6. Implement the two-pass fallback after the happy path works: crawl top `n`, clean, then crawl additional reranked candidates up to a dedicated crawl cap if retained results are below `n`.
7. Treat all-filtered/all-failed as `status: "empty"` with zero results and full count/filter metadata, not infrastructure failure. Treat global cleanup model unavailability as a clear error.

## Plan Shape

Recommended split:

1. **03-01 Crawl4AI service and bounded crawl foundation**: config, Compose service, crawl client, bounded concurrent crawl execution from reranked candidates, retry-once crawl failures, crawl metadata.
2. **03-02 Structured cleanup and clean result assembly**: cleanup schema/model/prompt, retained/filtered decisions, normal/debug response shape, excerpt cap, source/citation preservation.
3. **03-03 Fallback fill, failure semantics, docs, and eval fixtures**: two-pass fallback up to crawl cap, `complete`/`partial`/`empty` status, count summaries, docs, smoke/eval fixture coverage.

## Risks

- Crawl4AI server API shape may change across versions. Mitigate with a small normalizer, tests around expected response shapes, and version-pinned Docker image notes.
- Cleanup output may violate candidate ID or reason invariants. Mitigate with Zod parse plus local invariant validation.
- Token/cost blowups can occur if full markdown is sent unbounded. Mitigate with crawl max pages, cleanup concurrency, excerpt/debug caps, and pre-trimmed model input.
- Response contract changes may break Phase 2 tests. Mitigate by updating typed response fixtures deliberately and preserving source/rerank metadata in `meta`.

## Package Legitimacy Audit

- No new npm package is required for Phase 3. Existing runtime dependencies `openai` and `zod` cover cleanup structured outputs.
- crawl4ai is consumed as a Docker service using the official `unclecode/crawl4ai` image documented by Crawl4AI. The Node service should not install a Python package.

## RESEARCH COMPLETE

Phase 3 can be planned against existing TypeScript patterns plus official crawl4ai Docker/markdown behavior and OpenAI structured-output/eval guidance.
