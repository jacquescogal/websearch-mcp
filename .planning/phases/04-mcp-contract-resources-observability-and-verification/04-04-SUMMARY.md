---
phase: 04-mcp-contract-resources-observability-and-verification
plan: 04
subsystem: mcp
tags: [mcp, contract, smoke, typed-errors, verification]
requires:
  - phase: 04-mcp-contract-resources-observability-and-verification
    provides: v1 search schema, progress resources, prompt contracts, structured logs, and smoke verification from 04-01 through 04-03
provides:
  - tool-visible v1 contract fallback for clients that only expose tools
  - deterministic managed typed-error smoke verification
  - stale Docker/runtime contract diagnostics in the smoke client
  - visible health metadata for contract version and tool names
affects: [mcp-clients, contract-discovery, smoke-verification, phase-04]
tech-stack:
  added: []
  patterns: [tool-visible-contract-fallback, managed-smoke-server, structured-tool-error-results]
key-files:
  created:
    - src/mcp/tools/contract.ts
    - test/mcp-contract-tool.test.ts
    - test/smoke-diagnostics.test.ts
  modified:
    - src/mcp/server.ts
    - src/http.ts
    - src/mcp/tools/search.ts
    - scripts/smoke-mcp.ts
    - package.json
    - README.md
    - test/http.test.ts
    - test/search-tool.test.ts
key-decisions:
  - "Added a `contract` tool because some MCP client UIs expose tools but not resources or prompts."
  - "Typed-error smoke now starts a temporary local server with an unreachable SearXNG URL instead of depending on the user's current server configuration."
  - "Search failures return `isError: true` tool results with JSON text and structuredContent because the MCP SDK wraps thrown tool errors and drops custom error data over tools/call."
patterns-established:
  - "The contract tool reuses resource and prompt builders so the tool-visible fallback cannot drift from canonical MCP resources and prompts."
  - "Smoke diagnostics fail with rebuild guidance when a running server is missing the current `schemaVersion` or `status` contract fields."
requirements-completed:
  - MCP-02
  - MCP-03
  - MCP-04
  - MCP-05
  - PROG-02
  - PROG-03
  - PROG-04
  - PERF-04
duration: 45 min
completed: 2026-05-28
---

# Phase 04 Plan 04: Gap Closure Summary

**Tool-visible contract discovery and deterministic typed-error smoke for common MCP clients**

## Performance

- **Duration:** 45 min
- **Started:** 2026-05-28T10:45:00+08:00
- **Completed:** 2026-05-28T11:30:00+08:00
- **Tasks:** 4
- **Files modified:** 11

## Accomplishments

- Added a `contract` MCP tool that returns the v1 contract surface through `tools/call` for clients that do not surface `resources/list`, `resources/read`, `prompts/list`, or `prompts/get`.
- Added `/healthz` contract metadata so stale runtime/image mismatches are easier to spot outside MCP.
- Made typed-error smoke deterministic by spawning a temporary server with a deliberately broken SearXNG backend and verifying `SEARCH_FAILED` plus structured typed error fields.
- Updated smoke diagnostics and README guidance for stale Docker images, `docker compose up --build`, contract fallback usage, and managed typed-error smoke.

## Task Commits

1. **Task 1: Add failing tests for contract visibility and stale-runtime diagnostics** - `de8e4ab` (test)
2. **Task 2: Add a tool-visible v1 contract fallback** - `ae7d12f` (feat)
3. **Task 3: Make typed-error smoke deterministic and diagnostics explicit** - `6795023` (feat)
4. **Task 4: Re-run verification gates and update docs** - `97b8e1b` (docs)

**Plan metadata:** pending in summary commit.

## Files Created/Modified

- `src/mcp/tools/contract.ts` - Contract tool payload and registration for tool-only MCP clients.
- `src/mcp/server.ts` - Registers the new `contract` tool alongside `search`.
- `src/http.ts` - Adds `contractVersion` and `tools` to `/healthz`.
- `src/mcp/tools/search.ts` - Returns typed tool error results with structuredContent on failures.
- `scripts/smoke-mcp.ts` - Verifies contract tool, stale response diagnostics, and managed typed-error behavior.
- `package.json` - Makes `smoke:mcp:typed-error` build and run the managed typed-error path.
- `README.md` - Documents the contract fallback, current health response, smoke commands, stale-image guidance, and typed tool error shape.
- `test/mcp-contract-tool.test.ts` - Contract tool coverage.
- `test/http.test.ts` - Health contract metadata coverage.
- `test/search-tool.test.ts` - Typed tool error result coverage.
- `test/smoke-diagnostics.test.ts` - Smoke diagnostic string coverage.

## Decisions Made

- Used `contract` as the tool name to keep discovery obvious in clients that show only one flat tool list.
- Kept MCP resources and prompts canonical, with the tool fallback assembled from the same builders to avoid duplicate contract drift.
- Returned structured error tool results instead of relying on thrown `McpError.data`, because the SDK converts most thrown tool errors to `isError: true` text-only results over `tools/call`.

## Deviations from Plan

### Auto-fixed Issues

**1. Typed-error smoke needed a server-side structured error result**
- **Found during:** Task 3 (typed-error smoke)
- **Issue:** The managed smoke correctly forced a backend failure, but the MCP SDK converted thrown tool errors into `isError: true` text-only tool results, so custom typed data was not visible to clients.
- **Fix:** Changed the search catch path to return `isError: true` with JSON text and `structuredContent` containing `schemaVersion`, `status: "error"`, `errorCode`, `stage`, `retryable`, and `safeMessage`.
- **Files modified:** `src/mcp/tools/search.ts`, `test/search-tool.test.ts`, `scripts/smoke-mcp.ts`
- **Verification:** `npm run smoke:mcp:typed-error` reported `SEARCH_BACKEND_ERROR` with `stage: "search"` and `SEARCH_FAILED` progress.
- **Committed in:** `6795023`

---

**Total deviations:** 1 auto-fixed (runtime integration correctness).
**Impact on plan:** The change tightened the intended MCP client contract and did not add unrelated scope.

## Issues Encountered

- The sandbox blocks localhost/IPC binding for `tsx` and local HTTP tests, so `npm test` and `npm run smoke:mcp:typed-error` were verified with approved escalation.
- The unsafe-framing scan initially flagged the new README phrase `no-proxy`; the wording was revised to "safety boundary" while preserving the no-proxy/no-bypass statements elsewhere.

## Verification

- `npm test` - pass, 81 tests
- `npm run typecheck` - pass
- `npm run build` - pass
- `docker compose config >/tmp/websearch-compose-phase4-gap.yml` - pass
- `npm run smoke:mcp:typed-error` - pass, managed server returned `SEARCH_BACKEND_ERROR` and `SEARCH_FAILED`
- Raw-content/API-key/query redaction scan over `src`, `scripts`, `test`, and `README.md` - pass
- Unsafe proxy/bypass framing scan over `src`, `README.md`, and `.env.example` - pass

## User Setup Required

None - no external service configuration required beyond the existing `.env` variables documented for real search. After pulling these changes into Docker, rebuild with `docker compose up --build` so the running container includes the new contract tool and response shape.

## Next Phase Readiness

Phase 04 gap closure is ready for repeat UAT. The UAT gaps remain in `04-UAT.md` until the user reruns `$gsd-verify-work 04` and confirms the runtime behavior in their MCP client.

---
*Phase: 04-mcp-contract-resources-observability-and-verification*
*Completed: 2026-05-28*
