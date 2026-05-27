---
phase: 04-mcp-contract-resources-observability-and-verification
plan: 02
subsystem: mcp
tags: [mcp, resources, prompts, prompt-contracts, docs]
requires:
  - phase: 04-mcp-contract-resources-observability-and-verification
    provides: stable ProgressStage enum and search contract from 04-01
provides:
  - websearch://progress resource
  - websearch://prompts/rerank resource
  - websearch://prompts/cleanup resource
  - rerank and cleanup MCP prompt registrations
affects: [mcp-clients, prompt-contracts, phase-04]
tech-stack:
  added: []
  patterns: [static-mcp-resources, source-derived-prompt-contracts]
key-files:
  created:
    - src/mcp/resources.ts
    - src/mcp/prompts.ts
    - test/mcp-resources.test.ts
    - test/mcp-prompts.test.ts
  modified:
    - src/mcp/server.ts
    - README.md
key-decisions:
  - "MCP resources use static websearch:// URIs and JSON payloads with schemaVersion: v1."
  - "Prompt resources and MCP prompts derive active instructions from src/prompts and reason codes from Zod schema modules."
  - "Phase 4 exposes only active rerank and cleanup prompt contracts, not future search or crawl prompts."
patterns-established:
  - "Source-derived resource builders keep MCP resources and prompt registrations on the same payload contract."
  - "Docs tests scan README for exact resource URIs, prompt names, and the no-bypass safety boundary."
requirements-completed:
  - MCP-03
  - MCP-04
  - PROG-03
  - PRIV-03
duration: 5 min
completed: 2026-05-27
---

# Phase 04 Plan 02: MCP Resources and Prompt Contracts Summary

**Static websearch resources and active rerank/cleanup prompt contracts for MCP clients**

## Performance

- **Duration:** 5 min
- **Started:** 2026-05-27T16:57:48Z
- **Completed:** 2026-05-27T17:02:35Z
- **Tasks:** 3
- **Files modified:** 6

## Accomplishments

- Added `websearch://progress`, `websearch://prompts/rerank`, and `websearch://prompts/cleanup` as JSON MCP resources.
- Added MCP prompt registrations for `rerank` and `cleanup` only.
- Derived prompt contracts from active prompt text and schema reason-code modules.
- Documented resources, prompts, payload policy, and the no-proxy/no-bypass safety boundary in README.

## Task Commits

1. **Task 1: Add failing resource and prompt contract tests** - `32a504b` (test)
2. **Task 2: Implement websearch resources and active prompt registrations** - `3f81ff8` (feat)
3. **Task 3: Document MCP resources, prompts, and safety boundary** - `3f81ff8` (feat/docs)

**Plan metadata:** pending in summary commit.

## Files Created/Modified

- `src/mcp/resources.ts` - Static `websearch://` resource registration and source-derived payload builders.
- `src/mcp/prompts.ts` - MCP prompt registrations for `rerank` and `cleanup`.
- `src/mcp/server.ts` - Registers resources and prompts alongside the search tool.
- `test/mcp-resources.test.ts` - Resource payload and README documentation coverage.
- `test/mcp-prompts.test.ts` - Prompt listing/get contract coverage.
- `README.md` - MCP Resources And Prompts documentation.

## Decisions Made

- Used resource payload builders as the single source for both JSON resources and prompt Markdown.
- Kept prompt names short and active-only: `rerank` and `cleanup`.
- Kept human-readable resource content inside Markdown string fields while the outer payload remains parseable JSON.

## Deviations from Plan

None - plan executed exactly as written.

---

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope change.

## Issues Encountered

None.

## Verification

- `npm test` - pass, 74 tests
- `npm run typecheck` - pass
- `npm run build` - pass
- `npm test -- --test-name-pattern "resource|prompt|docs"` - pass
- README URI checks for all three `websearch://` resources - pass
- Unsafe framing scan over `src`, `README.md`, and `.env.example` - pass

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 04-03. The smoke client can now verify tool calls, progress, resources, prompts, and typed error behavior through real MCP client calls.

---
*Phase: 04-mcp-contract-resources-observability-and-verification*
*Completed: 2026-05-27*
