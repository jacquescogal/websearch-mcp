---
phase: 05-semantic-intent-search
plan: 01
subsystem: search
tags: [openai, semantic-query, zod, mcp-errors]
requires:
  - phase: 04-mcp-contract-resources-observability-and-verification
    provides: v1 MCP typed error and model-layer conventions
provides:
  - OpenAI structured semantic query generation module
  - Semantic query prompt with safe-search and source-constraint rules
  - Typed query-generation error mapping for MCP responses
affects: [semantic_search, search-pipeline, mcp-errors]
tech-stack:
  added: []
  patterns: [OpenAI Responses structured output, Zod schema validation, MCP-safe typed errors]
key-files:
  created:
    - src/search/semantic-query-schema.ts
    - src/search/semantic-query.ts
    - src/prompts/semantic-query.ts
    - test/semantic-query.test.ts
  modified:
    - src/config.ts
    - src/mcp/errors.ts
    - test/mcp-errors.test.ts
key-decisions:
  - "Semantic query generation uses WEBSEARCH_OPENAI_QUERY_MODEL when set and falls back to WEBSEARCH_OPENAI_RERANK_MODEL."
  - "Rejected generated query candidates remain module metadata for later debug-only exposure."
patterns-established:
  - "Semantic model calls follow rerank/cleanup OpenAI Responses parse patterns with no SDK retries."
  - "Provider query-generation failures map to safe MCP error data without raw provider detail."
requirements-completed: [SEM-02, SEM-03, SEM-04, SEM-05]
duration: 14 min
completed: 2026-05-28
---

# Phase 05 Plan 01: Semantic Query Generation Core Summary

**OpenAI structured semantic query generation with selected-query metadata, safe prompt constraints, and typed MCP-safe failures**

## Performance

- **Duration:** 14 min
- **Started:** 2026-05-28T09:44:59Z
- **Completed:** 2026-05-28T09:58:05Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments

- Added `semanticQueryDecisionSchema` for one selected query plus up to two rejected candidates.
- Implemented `generateSemanticQuery` with configurable OpenAI model selection, timeout handling, and no SDK retries.
- Added semantic query developer instructions that preserve `safesearch=2`, restrict `site:` usage to explicit intent, and forbid bypass/evasion framing.
- Extended MCP typed error mapping for semantic query configuration, model, and invalid-output failures.

## Task Commits

1. **Task 1: Add semantic query schema and failing tests** - `ce4f687` (test)
2. **Task 2: Implement OpenAI semantic query generation** - `95eafb7` (feat)
3. **Task 3: Add typed query generation errors** - `4c063a0` (feat)

## Files Created/Modified

- `src/search/semantic-query-schema.ts` - Zod schema for selected and rejected generated query candidates.
- `src/search/semantic-query.ts` - OpenAI query generation implementation and semantic query error classes.
- `src/prompts/semantic-query.ts` - Developer instructions for safe, bounded query generation.
- `src/config.ts` - Adds `WEBSEARCH_OPENAI_QUERY_MODEL` parsing.
- `src/mcp/errors.ts` - Adds query-generation typed error codes and stage.
- `test/semantic-query.test.ts` - Covers schema bounds, model selection, invalid output, config, SDK error, and timeout behavior.
- `test/mcp-errors.test.ts` - Covers safe MCP mapping for semantic query errors.

## Decisions Made

- Used the rerank model as the fallback query-generation model so deployments can opt in without a third required model variable.
- Kept invalid structured output non-retryable as an invariant failure, matching existing rerank/cleanup error semantics.

## Deviations from Plan

None - plan executed exactly as written.

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope change.

## Issues Encountered

- The initial RED test assertion matched Zod's array message instead of the custom total-candidate message; updated the assertion before implementation verification.

## User Setup Required

None - no external service configuration required.

## Verification

- `node --import tsx --test test/semantic-query.test.ts test/mcp-errors.test.ts` - passed
- `npm run typecheck` - passed
- `npm run build` - passed

## Next Phase Readiness

Ready for Plan 05-02 to carry optional intent through reranking and cleanup.

---
*Phase: 05-semantic-intent-search*
*Completed: 2026-05-28*
