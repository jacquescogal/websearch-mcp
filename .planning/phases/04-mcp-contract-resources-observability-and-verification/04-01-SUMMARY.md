---
phase: 04-mcp-contract-resources-observability-and-verification
plan: 01
subsystem: mcp
tags: [mcp, search, progress, errors, schema]
requires:
  - phase: 03-crawl-noise-reduction-and-result-assembly
    provides: clean search pipeline responses with complete, partial, and empty status semantics
provides:
  - v1 search tool output schema
  - six-step MCP progress lifecycle
  - safe typed JSON-RPC errors for search execution failures
affects: [mcp-clients, search-pipeline, phase-04]
tech-stack:
  added: []
  patterns: [mcp-output-schema, progress-observer, safe-error-mapping]
key-files:
  created:
    - src/mcp/tools/search-contract.ts
    - src/mcp/errors.ts
    - test/mcp-errors.test.ts
  modified:
    - src/mcp/progress.ts
    - src/mcp/tools/search.ts
    - src/search/pipeline.ts
    - src/search/types.ts
    - test/search-tool.test.ts
key-decisions:
  - "Search responses now include additive schemaVersion: v1."
  - "Pipeline modules emit local progress events without importing MCP SDK types."
  - "Execution failures are mapped to safe McpError data; partial and empty results remain successes."
patterns-established:
  - "Progress observer: search pipeline accepts an optional onProgress callback and the MCP layer translates events to notifications."
  - "Typed error adapter: internal errors map to stable client-visible errorCode, stage, retryable, and safeMessage fields."
requirements-completed:
  - MCP-02
  - MCP-05
  - PROG-02
  - PROG-03
  - PROG-04
duration: 9 min
completed: 2026-05-27
---

# Phase 04 Plan 01: Search Contract, Progress, and Typed Errors Summary

**v1 search output schema with ordered MCP progress notifications and safe typed JSON-RPC failures**

## Performance

- **Duration:** 9 min
- **Started:** 2026-05-27T16:48:00Z
- **Completed:** 2026-05-27T16:57:11Z
- **Tasks:** 3
- **Files modified:** 8

## Accomplishments

- Added `schemaVersion: "v1"` to the search pipeline response and registered an MCP `outputSchema`.
- Expanded progress from a start-only helper to a fixed six-step lifecycle ending in `SEARCH_COMPLETE`, with failure reporting through `SEARCH_FAILED`.
- Added safe typed MCP error mapping for rerank, cleanup, rate-limit, privacy, search, crawl, and unknown execution failures.
- Preserved completed `partial` and `empty` outcomes as successful structured results.

## Task Commits

1. **Task 1: Add failing contract tests for progress, schema, and typed errors** - `700bfd7` (test)
2. **Task 2: Implement v1 search output schema and progress observer** - `6300df3` (feat)
3. **Task 3: Implement safe typed MCP error mapping** - `6300df3` (feat)

**Plan metadata:** pending in summary commit.

## Files Created/Modified

- `src/mcp/tools/search-contract.ts` - MCP v1 search output schema.
- `src/mcp/errors.ts` - Safe `McpError` mapping with stable client-visible data.
- `src/mcp/progress.ts` - Fixed progress stage enum, total, reporter, and failure notification helper.
- `src/mcp/tools/search.ts` - Registers the output schema, passes progress into the pipeline, and maps failures.
- `src/search/pipeline.ts` - Emits local progress events and returns `schemaVersion: "v1"`.
- `src/search/types.ts` - Defines v1 response and pipeline progress observer types.
- `test/search-tool.test.ts` - Tool contract coverage for schema, progress, failures, and partial/empty success.
- `test/mcp-errors.test.ts` - Error mapping and redaction-safe message coverage.

## Decisions Made

- Kept progress transport-specific code in `src/mcp/progress.ts` while the search pipeline uses a local observer type.
- Used fixed `total: 6` for all success and failure progress notifications.
- Emitted a tool-layer `SEARCH_COMPLETE` fallback for injected pipelines that return a response but do not emit progress internally.
- Returned protocol-level `McpError` failures for thrown execution errors, matching the Phase 4 decision.

## Deviations from Plan

None - plan executed exactly as written.

---

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope change.

## Issues Encountered

The first implementation pass exposed two test-contract problems: one helper test referenced a missing rerank fixture, and the unknown-error classifier treated `https://` as an HTTP backend signal. Both were fixed inside the planned implementation commit and verified through the targeted suite and typecheck.

## Verification

- `npm test` - pass, 68 tests
- `npm run typecheck` - pass
- `npm run build` - pass
- Acceptance grep checks passed for `SEARCH_COMPLETE`, `SEARCH_FAILED`, `outputSchema: searchOutputSchema`, `schemaVersion: "v1"`, and stable error codes.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 04-02. The resource and prompt plan can import the stable `ProgressStage` enum and active prompt/schema modules to expose MCP-readable contracts.

---
*Phase: 04-mcp-contract-resources-observability-and-verification*
*Completed: 2026-05-27*
