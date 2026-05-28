---
phase: 04-mcp-contract-resources-observability-and-verification
plan: 05
subsystem: search-pipeline
tags: [mcp, search-contract, cleanup, typed-errors, gap-closure]
requires:
  - phase: 04-mcp-contract-resources-observability-and-verification
    provides: v1 search contract, typed errors, progress sequence, and repeat UAT gap diagnosis
provides:
  - best-effort retryable cleanup model failure degradation
  - cleanup_failed metadata for candidates whose cleanup model call failed
  - fallback cleanup continuation after retryable cleanup model failures
  - hard typed errors preserved for cleanup config and invariant failures
affects: [mcp-clients, search-results, cleanup, observability]
tech-stack:
  added: []
  patterns: [metadata-only-degradation, typed-hard-failure-preservation]
key-files:
  created:
    - .planning/phases/04-mcp-contract-resources-observability-and-verification/04-05-SUMMARY.md
  modified:
    - src/search/pipeline.ts
    - src/search/cleanup.ts
    - test/search-pipeline-clean-results.test.ts
    - test/search-tool.test.ts
    - test/cleanup.test.ts
    - README.md
    - .planning/phases/04-mcp-contract-resources-observability-and-verification/04-UAT.md
key-decisions:
  - "Retryable cleanup model-call failures are represented as per-candidate `cleanup_failed` metadata instead of aborting the whole search."
  - "The pipeline never returns uncleaned content when cleanup fails; failed cleanup candidates are filtered metadata-only."
  - "Cleanup configuration errors and cleanup schema/invariant errors remain hard typed MCP errors with `SEARCH_FAILED`."
requirements-completed:
  - MCP-02
  - MCP-05
  - PROG-02
  - PROG-04
  - PERF-04
duration: 35 min
completed: 2026-05-28
---

# Phase 04 Plan 05: Gap Closure Summary

**Retryable cleanup failures now preserve the normal search contract**

## Performance

- **Duration:** 35 min
- **Started:** 2026-05-28T11:41:00+08:00
- **Completed:** 2026-05-28T12:16:00+08:00
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments

- Added regression coverage for the UAT gap where real searches returned `CLEANUP_MODEL_ERROR` after successful search and rerank.
- Changed the pipeline so retryable `CleanupModelError` batches become `cleanup_failed` filtered metadata and can complete as `partial` or `empty` with `SEARCH_COMPLETE`.
- Preserved hard typed-error behavior for cleanup configuration failures and cleanup output/schema invariant failures.
- Updated README and UAT notes with the retest path for normal search calls after rebuilding Docker.

## Task Commits

1. **Task 1: Add failing tests for cleanup model failure degradation** - `5515de7` (test)
2. **Task 2: Convert retryable cleanup model failures into metadata-only filtered candidates** - `75bb269` (fix)
3. **Task 2 hardening: Keep cleanup schema failures typed** - `386e0e3` (fix)
4. **Task 3: Document cleanup failure semantics and rerun verification** - `ef02536` (docs)

**Plan metadata:** pending in summary commit.

## Files Created/Modified

- `src/search/pipeline.ts` - Converts retryable cleanup model failures to `cleanup_failed` metadata and continues fallback processing.
- `src/search/cleanup.ts` - Classifies local structured-output schema failures as cleanup invariant errors.
- `test/search-pipeline-clean-results.test.ts` - Covers `empty` and `partial` completed responses after cleanup model failure.
- `test/search-tool.test.ts` - Verifies cleanup configuration and invariant failures still emit typed errors.
- `test/cleanup.test.ts` - Covers cleanup structured-output schema failure classification.
- `README.md` - Documents cleanup failure semantics for operators and MCP clients.
- `.planning/phases/04-mcp-contract-resources-observability-and-verification/04-UAT.md` - Marks the gap implemented and ready for repeat UAT.

## Decisions Made

- Used the existing `cleanup_failed` reason code so degraded cleanup failures share the same metadata surface as normal cleanup filtering.
- Kept cleanup model-call failures retryable and metadata-only, because returning uncleaned markdown would violate the clean-results contract.
- Treated local schema validation failures as invariant failures, not transient model-call failures, so contract-breaking output still gets a typed `CLEANUP_OUTPUT_INVALID` error.

## Deviations from Plan

### Auto-fixed Issues

**1. Cleanup schema failures were too broad under `CleanupModelError`**
- **Found during:** Task 3 pre-verification review
- **Issue:** Local Zod validation failures from cleanup structured output were wrapped as `CleanupModelError`, which would have been degraded into `cleanup_failed` metadata.
- **Fix:** Added `ZodError` handling in `cleanupCandidates` to throw `CleanupInvariantError` for invalid structured output, plus a focused regression test.
- **Files modified:** `src/search/cleanup.ts`, `test/cleanup.test.ts`
- **Verification:** `node --import tsx --test test/cleanup.test.ts` passed.
- **Committed in:** `386e0e3`

---

**Total deviations:** 1 auto-fixed (error classification correctness).
**Impact on plan:** The change tightened the intended hard-error boundary and did not add unrelated scope.

## Issues Encountered

- The redaction scan reports expected fixture/config/docs references such as `.env.example`, `OPENAI_API_KEY`, and tests that assert raw query text is absent.
- The unsafe-framing scan reports only explicit no-proxy/no-bypass safety boundary language and prompt restrictions.

## Verification

- `node --import tsx --test test/cleanup.test.ts test/search-pipeline-clean-results.test.ts test/search-tool.test.ts` - pass, 41 tests
- `npm test` - pass, 85 tests
- `npm run typecheck` - pass
- `npm run build` - pass
- `docker compose config --quiet` - pass
- `npm run smoke:mcp:typed-error` - pass, managed server returned `SEARCH_BACKEND_ERROR` and `SEARCH_FAILED`
- Raw-content/API-key/query redaction scan over `src`, `scripts`, `test`, `README.md`, and `.env.example` - pass after inspecting expected references
- Unsafe proxy/bypass framing scan over `src`, `README.md`, and `.env.example` - pass after inspecting explicit safety-boundary language

## User Setup Required

Rebuild the running Docker image with `docker compose up --build` before retesting through a real MCP client, otherwise the old container can still return the prior cleanup hard-failure behavior.

## Next Phase Readiness

Phase 04 is ready for repeat UAT. Rerun `$gsd-verify-work 04`, especially Test 2 with a normal `search` call such as `{ "query": "Jacques Cogal", "n": 5 }`.

---
*Phase: 04-mcp-contract-resources-observability-and-verification*
*Completed: 2026-05-28*
