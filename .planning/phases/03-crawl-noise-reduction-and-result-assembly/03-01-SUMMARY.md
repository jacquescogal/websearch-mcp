---
phase: 03-crawl-noise-reduction-and-result-assembly
plan: 01
subsystem: search
tags: [crawl4ai, docker-compose, pipeline, search, typescript]
requires:
  - phase: 02-safe-search-reranking-and-local-privacy-rotation
    provides: selected reranked crawl candidates and fail-closed reranking
provides:
  - Active crawl4ai runtime configuration and Compose service wiring
  - crawl4ai HTTP client with normalized markdown/citation metadata
  - Bounded post-rerank crawl stage with retry-once failure metadata
affects: [phase-03-cleanup, phase-04-mcp-contract, search-pipeline]
tech-stack:
  added: []
  patterns: [native-fetch-client, dependency-injected-pipeline, bounded-concurrency]
key-files:
  created:
    - src/search/crawl4ai-client.ts
    - test/crawl4ai-client.test.ts
    - test/search-pipeline-clean-results.test.ts
  modified:
    - src/config.ts
    - src/search/types.ts
    - src/search/pipeline.ts
    - docker-compose.yml
    - .env.example
    - test/search-tool.test.ts
    - test/docker-compose.test.ts
key-decisions:
  - "Used the documented crawl4ai Docker service through native fetch rather than adding a Node/Python package dependency."
  - "Kept crawl4ai internal to the Compose network with expose only and no host-published crawl port."
  - "Recorded failed crawls in metadata and excluded failed candidates from normal results until cleanup assembly lands."
patterns-established:
  - "Crawl dependencies are injected into createSearchPipeline for deterministic tests."
  - "Crawl metadata is separated from normal result fields so full page text does not leak into standard responses."
requirements-completed:
  - CRAWL-01
  - CRAWL-02
  - CRAWL-03
  - PERF-01
  - PERF-02
duration: 20 min
completed: 2026-05-27
---

# Phase 03 Plan 01: Crawl4AI Foundation Summary

**Bounded crawl4ai-backed crawl stage after reranking with structured crawl metadata and local Compose service wiring**

## Performance

- **Duration:** 20 min
- **Started:** 2026-05-27T15:24:02Z
- **Completed:** 2026-05-27T15:44:16Z
- **Tasks:** 3
- **Files modified:** 13

## Accomplishments

- Added active crawl config for `WEBSEARCH_CRAWL4AI_URL`, timeout, concurrency, and max-page cap with validation against rerank candidate limits.
- Added `src/search/crawl4ai-client.ts` to POST selected URLs to crawl4ai and normalize markdown, citations, cleaned HTML, HTTP status, timing, and failures.
- Integrated bounded crawling into `createSearchPipeline` after reranking, including retry-once transient failures and `meta.crawling` counts.
- Added crawl4ai to Docker Compose without a host-published port and documented active crawl env vars in `.env.example`.

## Task Commits

1. **Task 1: Add failing crawl4ai config, client, and pipeline contracts** - `24b658c` (test)
2. **Task 2: Implement crawl4ai client, active config, and bounded pipeline crawl** - `c19389c` (feat)
3. **Task 3: Wire crawl4ai Docker service and env documentation** - `6d6a15b` (chore)

## Files Created/Modified

- `src/search/crawl4ai-client.ts` - crawl4ai HTTP client, response normalizer, and crawl failure classifier.
- `src/config.ts` - active crawl4ai URL, timeout, concurrency, and max-page config.
- `src/search/types.ts` - crawl status, failure, crawled candidate, metadata, and executor types.
- `src/search/pipeline.ts` - selected-only bounded crawl orchestration and crawl metadata assembly.
- `docker-compose.yml` - internal crawl4ai service and MCP server env pass-through.
- `.env.example` - active Phase 3 crawl variables.
- `test/crawl4ai-client.test.ts` - client success, string markdown, non-OK, malformed JSON, and timeout coverage.
- `test/search-pipeline-clean-results.test.ts` - selected-only crawl ordering, crawl cap, retry, and metadata-only failure coverage.

## Decisions Made

- Used `unclecode/crawl4ai:latest` for the initial Compose service because the plan allowed latest or a pinned tag selected during implementation.
- Sent crawl requests as `{ urls: [candidate.url] }` to keep the client compatible with crawl4ai batch-style server APIs while still using one selected candidate per call.
- Preserved the Phase 2 `crawlCandidates` list as the selected reranked candidates, while `meta.crawling.candidates` records which subset was actually attempted under `WEBSEARCH_CRAWL_MAX_PAGES`.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- The initial Compose test used a broad regex that matched the MCP server `ports:` block after `crawl4ai` appeared in `depends_on`. Fixed the test to inspect only the actual `crawl4ai` service section.

## Verification

- `npm test` - passed, 52 tests.
- `npm run typecheck` - passed.
- `docker compose config` - passed.
- `npm test -- --test-name-pattern "Compose|crawl4ai"` - passed.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plan 03-02 can build cleanup/noise reduction on top of a tested `CrawledCandidate` contract and `meta.crawling` response metadata. No blockers.

---
*Phase: 03-crawl-noise-reduction-and-result-assembly*
*Completed: 2026-05-27*
