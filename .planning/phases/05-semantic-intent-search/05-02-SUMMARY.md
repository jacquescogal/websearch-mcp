---
phase: 05-semantic-intent-search
plan: 02
subsystem: search
tags: [classic-search, intent, rerank, cleanup, evidence]
requires:
  - phase: 03-crawl-noise-reduction-and-result-assembly
    provides: search pipeline, crawl, cleanup, partial/empty semantics
  - phase: 04-mcp-contract-resources-observability-and-verification
    provides: stable MCP search schema and progress lifecycle
provides:
  - Optional `intent` input for classic `search`
  - Intent-aware rerank and cleanup model inputs
  - Answer-oriented snippets and `intentMatch` metadata
affects: [search, semantic_search, cleanup, rerank, mcp-contract]
tech-stack:
  added: []
  patterns: [additive MCP input schema, intent-aware cleanup validation, nullable structured-output fields normalized internally]
key-files:
  created: []
  modified:
    - src/search/types.ts
    - src/search/pipeline.ts
    - src/search/reranker.ts
    - src/search/cleanup.ts
    - src/search/cleanup-schema.ts
    - src/prompts/rerank.ts
    - src/prompts/cleanup.ts
    - src/mcp/tools/search.ts
    - src/mcp/tools/search-contract.ts
    - test/search-tool.test.ts
    - test/reranker.test.ts
    - test/cleanup.test.ts
key-decisions:
  - "Classic search intent never changes the executed SearXNG query and does not emit QUERY_GENERATED."
  - "Intent-aware cleanup uses nullable structured-output fields for OpenAI compatibility, then normalizes them to optional response fields."
patterns-established:
  - "Search pipeline semantic metadata is additive under `meta.semantic`."
  - "Intent-aware retained cleanup requires answerSnippet and high/medium/low intentMatch, with low retained only for explicit partial/diagnostic reasons."
requirements-completed: [SEM-01, INTENT-01, INTENT-02, INTENT-03, INTENT-04]
duration: 6 min
completed: 2026-05-28
---

# Phase 05 Plan 02: Shared Intent-Aware Search Pipeline Summary

**Classic search can keep a caller-supplied query fixed while using optional intent for ranking, cleanup, snippets, and evidence metadata**

## Performance

- **Duration:** 6 min
- **Started:** 2026-05-28T09:58:05Z
- **Completed:** 2026-05-28T10:04:28Z
- **Tasks:** 3
- **Files modified:** 12

## Accomplishments

- Added optional trimmed `intent` to the classic `search` input schema without changing `query` or `n`.
- Passed intent through reranker and cleanup model inputs while preserving the exact SearXNG query.
- Added `meta.semantic.intent` for classic `search.intent` responses without generated-query fields.
- Added intent-aware cleanup validation for `answerSnippet`, `intentMatch`, and low-match filtering.
- Used `answerSnippet` as the response snippet when present while preserving grounded `evidenceExcerpt` and citation URL validation.

## Task Commits

1. **Tasks 1-3: Optional intent tests, pipeline/rerank wiring, and cleanup filtering** - `accd72e` (feat)

## Files Created/Modified

- `src/search/types.ts` - Adds optional intent, semantic metadata, answer snippets, and intent-match result fields.
- `src/search/pipeline.ts` - Carries intent through reranking and cleanup and emits `meta.semantic`.
- `src/search/reranker.ts` - Includes optional intent in model input.
- `src/search/cleanup.ts` - Normalizes nullable structured output and validates intent-aware retained results.
- `src/search/cleanup-schema.ts` - Adds OpenAI-compatible nullable `answerSnippet` and `intentMatch`.
- `src/prompts/rerank.ts` - Documents intent-aware ranking with fixed executed query.
- `src/prompts/cleanup.ts` - Documents single-page answer snippets, strict intent filtering, and no cross-page synthesis.
- `src/mcp/tools/search.ts` - Accepts optional `intent`.
- `src/mcp/tools/search-contract.ts` - Allows optional result `intentMatch`.
- `test/search-tool.test.ts` - Covers optional intent validation, no query generation progress, fixed query, and semantic metadata.
- `test/reranker.test.ts` - Covers intent in reranker model input.
- `test/cleanup.test.ts` - Covers answer snippet, intent match, and low-match rejection.

## Decisions Made

- Implemented nullable cleanup schema fields instead of optional schema fields because OpenAI structured outputs require all schema fields to be required; the runtime normalizes nulls away before returning results.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] OpenAI structured-output optional field incompatibility**
- **Found during:** Task 3 (intent-aware cleanup fields)
- **Issue:** `zodTextFormat` rejected optional cleanup fields because the Responses structured-output API requires required fields.
- **Fix:** Made `answerSnippet` and `intentMatch` nullable in the model schema, then normalized null values to omitted optional fields in application output.
- **Files modified:** `src/search/cleanup-schema.ts`, `src/search/cleanup.ts`, `test/cleanup.test.ts`
- **Verification:** Cleanup tests, search tests, typecheck, and build passed.
- **Committed in:** `accd72e`

---

**Total deviations:** 1 auto-fixed (1 blocking).
**Impact on plan:** Preserves the intended public contract while satisfying OpenAI structured-output constraints.

## Issues Encountered

- Task-level changes landed in one implementation commit rather than three separate commits because the schema, pipeline, and tests were tightly coupled during the OpenAI structured-output fix.

## User Setup Required

None - no external service configuration required.

## Verification

- `node --import tsx --test test/search-tool.test.ts test/search-pipeline-clean-results.test.ts test/reranker.test.ts test/cleanup.test.ts` - passed
- `npm run typecheck` - passed
- `npm run build` - passed

## Next Phase Readiness

Ready for Plan 05-03 to add the `semantic_search` MCP tool on top of the semantic query generator and intent-aware pipeline.

---
*Phase: 05-semantic-intent-search*
*Completed: 2026-05-28*
