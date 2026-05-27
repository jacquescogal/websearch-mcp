---
phase: 02-safe-search-reranking-and-local-privacy-rotation
plan: 01
subsystem: search
tags: [mcp, searxng, docker, typescript, safe-search]

requires:
  - phase: 01-mcp-runtime-foundation
    provides: "Streamable HTTP MCP runtime, search tool registration, progress helper, and result-count validation contract"
provides:
  - "SearXNG-backed MCP search pipeline"
  - "Strict SearXNG request construction with format=json and safesearch=2"
  - "Runtime config for trusted SearXNG URL, search timeout, and rerank candidate cap"
  - "Local Docker Compose SearXNG service with JSON output enabled"
affects: [phase-02-reranking, phase-03-crawl, mcp-search-contract, docker-runtime]

tech-stack:
  added: []
  patterns:
    - "Thin MCP tool delegates to injectable search pipeline after SEARCH_START"
    - "SearXNG client owns hard-forced request policy and normalization"
    - "Runtime config validates candidate capacity cannot undercut max result count"

key-files:
  created:
    - src/search/types.ts
    - src/search/searxng-client.ts
    - src/search/pipeline.ts
    - test/searxng-client.test.ts
    - searxng/settings.yml
  modified:
    - src/config.ts
    - src/mcp/tools/search.ts
    - test/search-tool.test.ts
    - test/http.test.ts
    - docker-compose.yml
    - .env.example

key-decisions:
  - "Kept safe-search enforcement out of runtime config; every SearXNG request hard-forces safesearch=2."
  - "Required WEBSEARCH_RERANK_CANDIDATES to be at least WEBSEARCH_MAX_RESULTS so n=20 stays serviceable."
  - "Kept SearXNG internal to the Docker Compose network by default; only the MCP server is host-published."

patterns-established:
  - "Search tool tests can inject a SearchPipeline while production uses createSearchPipeline(config)."
  - "Outbound search clients normalize external JSON into stable candidate IDs before pipeline assembly."

requirements-completed: [SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05]

duration: 7min 22s
completed: 2026-05-27
---

# Phase 02 Plan 01: Safe SearXNG Search Summary

**SearXNG-backed MCP search with strict safe-search request policy, preserved result-count limits, and Docker-local JSON search service**

## Performance

- **Duration:** 7min 22s
- **Started:** 2026-05-27T10:45:14Z
- **Completed:** 2026-05-27T10:52:36Z
- **Tasks:** 3
- **Files modified:** 11

## Accomplishments

- Replaced the deterministic runtime search path with a real pipeline that queries the configured SearXNG service and returns serializable MCP `structuredContent`.
- Added tested SearXNG request construction that always sends `q`, `format=json`, `pageno=1`, and hard-forced `safesearch=2`.
- Preserved the Phase 1 result-count contract: default `n=5`, custom `n=20`, hard max `20`, and rejection above configured maximum.
- Added rerank-candidate capacity config so later reranking cannot request fewer candidates than the configured result maximum.
- Wired a local SearXNG Compose service with repo-owned JSON-enabled settings and no public SearXNG host port by default.

## Task Commits

1. **Task 1: Add failing safe SearXNG search contracts** - `2b4dc8f` (test)
2. **Task 2: Implement safe SearXNG pipeline** - `e17b05f` (feat)
3. **Task 3: Wire Docker SearXNG service and active env contract** - `2f56766` (feat)

## Files Created/Modified

- `src/search/types.ts` - Shared search input, candidate, pipeline result, response, and pipeline function contracts.
- `src/search/searxng-client.ts` - Native-fetch SearXNG client with strict request params, timeout handling, response validation, and candidate normalization.
- `src/search/pipeline.ts` - Configured search pipeline that caps upstream candidate work and returns SearXNG-backed MCP response data.
- `src/config.ts` - Added SearXNG URL, search timeout, and rerank candidate limit config with validation.
- `src/mcp/tools/search.ts` - Kept input schema/progress behavior and delegated runtime execution to the search pipeline.
- `test/search-tool.test.ts` - Replaced deterministic-output assertion with injected pipeline delegation and added config-capacity tests.
- `test/searxng-client.test.ts` - Added local HTTP server tests for request params, normalization, non-OK responses, malformed JSON, and timeout behavior.
- `test/http.test.ts` - Updated typed runtime config fixture for the new config fields.
- `docker-compose.yml` - Added internal SearXNG service and MCP server env wiring.
- `searxng/settings.yml` - Enabled JSON search output and strict safe-search defaults for local SearXNG.
- `.env.example` - Promoted active Phase 2 SearXNG settings and documented strict safe search as server-enforced policy.

## Decisions Made

- Safe-search is a server policy, not a preference. No `RuntimeConfig` field or MCP input can lower the SearXNG `safesearch=2` request parameter.
- The pipeline fetches at least the requested count and at least `WEBSEARCH_MAX_RESULTS`, bounded by `WEBSEARCH_RERANK_CANDIDATES`; config loading rejects under-capacity rerank candidate limits.
- SearXNG remains internal to Docker Compose by default using `expose`, while the MCP server remains bound to the local host-published port.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Updated existing HTTP test fixture for expanded RuntimeConfig**
- **Found during:** Task 2
- **Issue:** Extending `RuntimeConfig` made the existing typed `test/http.test.ts` fixture incomplete for `npm run typecheck`.
- **Fix:** Added `searxngUrl`, `searchTimeoutMs`, and `rerankCandidateLimit` to the fixture.
- **Files modified:** `test/http.test.ts`
- **Verification:** `npm run typecheck` passed.
- **Committed in:** `e17b05f`

**2. [Rule 3 - Blocking] Fixed local SearXNG test server helper typing**
- **Found during:** Task 2
- **Issue:** `npm run typecheck` inferred the `createServer` options overload for the test helper and reported implicit `any` parameters.
- **Fix:** Added an explicit `RequestListener` type using `IncomingMessage` and `ServerResponse`.
- **Files modified:** `test/searxng-client.test.ts`
- **Verification:** `npm test` and `npm run typecheck` passed.
- **Committed in:** `e17b05f`

---

**Total deviations:** 2 auto-fixed (2 blocking)
**Impact on plan:** Both fixes were required to preserve strict TypeScript verification after planned contract changes. No scope expansion.

## Issues Encountered

- TDD RED behaved as expected: the focused test run failed for missing SearXNG client implementation, missing rerank candidate config, and the old deterministic search path ignoring injected pipeline delegation.
- No authentication gates or package installation gates occurred.

## Verification

- `npm test` - 19/19 tests passed.
- `npm run typecheck` - TypeScript completed with exit code 0.
- `docker compose config` - rendered both `mcp-server` and internal `searxng` services successfully.
- `rg -n "safesearch.*[01]|WEBSEARCH_SEARXNG_SAFESEARCH.*config|safe.?search.*input" src test || true` - no runtime downgrade path found.
- `rg -n "buildDeterministicResult|deterministic-stub|Deterministic result|meta\\.upstream.*none" src test || true` - no deterministic runtime search path remains.

## Known Stubs

None.

## Self-Check: PASSED

- Found summary file and created runtime files: `src/search/types.ts`, `src/search/searxng-client.ts`, `src/search/pipeline.ts`, and `searxng/settings.yml`.
- Found task commits: `2b4dc8f`, `e17b05f`, and `2f56766`.

## User Setup Required

None - no external service configuration required for this plan.

## Next Phase Readiness

- The next Phase 2 reranking plan can consume normalized SearXNG candidates and the `WEBSEARCH_RERANK_CANDIDATES` capacity guard.
- Phase 3 crawl work can rely on stable candidate IDs, title, URL, snippet, engine metadata, and bounded upstream search work.

---
*Phase: 02-safe-search-reranking-and-local-privacy-rotation*
*Completed: 2026-05-27*
