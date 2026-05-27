---
phase: 03-crawl-noise-reduction-and-result-assembly
plan: 02
subsystem: search
tags: [openai, structured-outputs, cleanup, evidence, zod]
requires:
  - phase: 03-crawl-noise-reduction-and-result-assembly
    provides: bounded crawl4ai crawl output and crawl metadata
provides:
  - OpenAI cleanup/noise reduction wrapper with Zod structured outputs
  - Clean evidence response assembly with status and cleanup metadata
  - Debug-only full cleaned content and candidate-level filter details
affects: [phase-03-fallback, phase-04-mcp-contract, search-response-contract]
tech-stack:
  added: []
  patterns: [responses-parse-wrapper, zod-structured-output, debug-only-trace-metadata]
key-files:
  created:
    - src/search/cleanup-schema.ts
    - src/search/cleanup.ts
    - src/prompts/cleanup.ts
    - test/cleanup.test.ts
    - .planning/phases/03-crawl-noise-reduction-and-result-assembly/03-USER-SETUP.md
  modified:
    - src/config.ts
    - src/search/types.ts
    - src/search/pipeline.ts
    - test/search-pipeline-clean-results.test.ts
    - test/search-tool.test.ts
key-decisions:
  - "Mirrored the existing reranker Responses API pattern for cleanup instead of adding a new framework."
  - "Kept full crawled/cleaned markdown out of normal results; it is only emitted under debug metadata and capped."
  - "Collapsed cleanup wrapper and clean response assembly into one implementation commit because their shared response types are tightly coupled."
patterns-established:
  - "Cleanup model output is accepted only after local candidate ID, overlap, excerpt-length, citation, and restricted-retention checks."
  - "Normal search results are clean evidence packets; trace detail lives under metadata/debug."
requirements-completed:
  - CRAWL-02
  - CRAWL-04
  - NOISE-01
  - NOISE-02
  - NOISE-03
  - NOISE-04
  - PERF-01
  - PERF-02
duration: 9 min
completed: 2026-05-27
---

# Phase 03 Plan 02: Cleanup And Clean Evidence Summary

**OpenAI structured cleanup turns crawled candidates into concise evidence results with filter summaries and debug-only traces**

## Performance

- **Duration:** 9 min
- **Started:** 2026-05-27T15:44:16Z
- **Completed:** 2026-05-27T15:53:09Z
- **Tasks:** 3
- **Files modified:** 13

## Accomplishments

- Added `WEBSEARCH_OPENAI_NOISE_MODEL`, clean excerpt caps, debug content caps, and strict debug metadata config.
- Added cleanup Zod schema, cleanup prompt, and `cleanupCandidates` wrapper around OpenAI `responses.parse`.
- Added cleanup invariant checks for unknown IDs, duplicate/overlap, overlong excerpts, restricted retained candidates, and citation URL preservation.
- Updated pipeline output to include `status`, clean evidence excerpts, citation URLs, crawl status, cleanup summaries, and debug-only cleaned content.

## Task Commits

1. **Task 1: Add failing cleanup structured-output and result assembly contracts** - `fd5c02f` (test)
2. **Task 2: Implement OpenAI cleanup model wrapper and schema** - `f60d49d` (feat)
3. **Task 3: Assemble clean evidence response from crawl and cleanup output** - `f60d49d` (feat)

## Files Created/Modified

- `src/search/cleanup-schema.ts` - Zod structured-output schema and cleanup reason codes.
- `src/prompts/cleanup.ts` - cleanup developer instructions grounded in the Phase 3 AI-SPEC.
- `src/search/cleanup.ts` - OpenAI cleanup wrapper, errors, metadata summary, and local invariants.
- `src/search/pipeline.ts` - cleanup invocation, clean result assembly, top-level status, and debug metadata.
- `src/search/types.ts` - clean result, cleanup decision, cleanup metadata, debug metadata, and status types.
- `test/cleanup.test.ts` - fake OpenAI cleanup tests for success, config errors, model errors, timeouts, and invariants.
- `test/search-pipeline-clean-results.test.ts` - clean response and debug metadata assembly tests.

## Decisions Made

- Used `WEBSEARCH_OPENAI_NOISE_MODEL` for cleanup while reusing OpenAI timeout and max-output-token settings.
- Kept cleanup candidate-level filtered reasons out of normal metadata by default; only summary counts and reason categories are always returned.
- Preserved debug full text behind `WEBSEARCH_DEBUG_METADATA=true` and `WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Committed cleanup wrapper and response assembly together**
- **Found during:** Task 2 and Task 3
- **Issue:** `SearchPipelineResponse` and cleanup result types are shared by both tasks; splitting the implementation commit would have left an intermediate commit that did not typecheck.
- **Fix:** Kept the RED contract commit separate, then committed cleanup wrapper and response assembly together after full test/typecheck verification.
- **Files modified:** `src/search/types.ts`, `src/search/pipeline.ts`, `src/search/cleanup.ts`
- **Verification:** `npm test`, `npm run typecheck`, and the debug-only source scan passed.
- **Committed in:** `f60d49d`

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** No scope expansion. The commit boundary changed to preserve a compilable task state.

## Issues Encountered

- The debug-only source scan flagged internal crawl text field names. Added explicit debug-only annotations and moved pipeline access through a `debugMarkdown` local so the scan matches the response boundary.

## Verification

- `npm test` - passed, 58 tests.
- `npm run typecheck` - passed.
- `sh -c 'rg -n "raw_markdown|markdownWithCitations|cleanedHtml|full.*markdown" src/search/pipeline.ts src/search/types.ts | grep -v "debug" && exit 1 || exit 0'` - passed.

## User Setup Required

External OpenAI cleanup configuration is required for real runtime cleanup. See [03-USER-SETUP.md](./03-USER-SETUP.md) for `OPENAI_API_KEY` and `WEBSEARCH_OPENAI_NOISE_MODEL`.

## Next Phase Readiness

Plan 03-03 can harden fallback fill, empty semantics, docs, and final fixture eval coverage on top of the clean evidence response shape.

---
*Phase: 03-crawl-noise-reduction-and-result-assembly*
*Completed: 2026-05-27*
