---
phase: 01-mcp-runtime-foundation
plan: 01
subsystem: api
tags: [mcp, streamable-http, express, typescript, zod, node-test]

requires: []
provides:
  - Node.js 24 TypeScript runtime scaffold with approved MCP SDK dependencies
  - Streamable HTTP MCP endpoint at /mcp and health endpoint at /healthz
  - Deterministic search tool with query/n validation and SEARCH_START progress
  - SDK smoke client for initialize, tools/list, tools/call, and progress observation
affects: [phase-01-plan-02, phase-02-search, phase-04-mcp-contract]

tech-stack:
  added: [@modelcontextprotocol/sdk@1.29.0, express@5.2.1, zod@4.4.3, typescript@6.0.3, tsx@4.22.3, node:test]
  patterns: [strict ESM TypeScript, stateless Streamable HTTP transport, request-scoped progress notifications, explicit Host/Origin validation]

key-files:
  created: [.gitignore, package.json, package-lock.json, tsconfig.json, scripts/smoke-mcp.ts, test/search-tool.test.ts, test/http.test.ts, src/config.ts, src/mcp/progress.ts, src/mcp/tools/search.ts, src/mcp/server.ts, src/http.ts, src/index.ts]
  modified: []

key-decisions:
  - "Use MCP SDK v1.29.0 with Express and Zod per Phase 1 research."
  - "Expose only Streamable HTTP at /mcp; no stdio or legacy SSE transport was added."
  - "Keep Phase 1 search deterministic and local, with real SearXNG/crawl4ai/OpenAI integration deferred."

patterns-established:
  - "Config loads from WEBSEARCH_* env vars and rejects invalid result-limit relationships at startup."
  - "MCP tool code returns content plus structuredContent and emits progress only when _meta.progressToken is present."
  - "HTTP runtime validates Host and Origin before MCP transport handling."

requirements-completed: [MCP-01, RUN-02, RUN-03, RUN-04, PROG-01]

duration: 24min
completed: 2026-05-27
---

# Phase 01 Plan 01: MCP Runtime Foundation Summary

**Streamable HTTP MCP runtime with deterministic search, SEARCH_START progress, and SDK smoke verification**

## Performance

- **Duration:** 24 min
- **Started:** 2026-05-27T08:22:00Z
- **Completed:** 2026-05-27T08:46:29Z
- **Tasks:** 3
- **Files modified:** 13

## Accomplishments

- Created the Node.js/TypeScript scaffold with the approved direct dependency set and generated `package-lock.json`.
- Implemented a deterministic `search` tool that trims/rejects query input, defaults `n` to 5, rejects values above the configured max of 20, and returns structured output.
- Added `SEARCH_START` progress emission that sends exactly one notification only when a progress token is present.
- Exposed `/healthz` and `/mcp` over Express with local Host/Origin validation.
- Added node:test coverage and an SDK smoke script that verifies initialize/connect, tools/list, tools/call, structured output, and observed progress.

## Task Commits

1. **Task 1: Create scaffold and red MCP smoke contract** - `69e790d` (test)
2. **Task 2 RED: Add failing progress contract** - `987fd52` (test)
3. **Task 2 GREEN: Implement deterministic search core** - `2e48d4b` (feat)
4. **Task 3 RED: Add failing HTTP runtime contract** - `9553aa2` (test)
5. **Task 3 GREEN: Expose Streamable HTTP runtime** - `e1680b9` (feat)

## Files Created/Modified

- `.gitignore` - Ignores generated `node_modules/` and `dist/` output.
- `package.json` - Defines approved dependencies and scripts for dev, build, start, typecheck, test, and MCP smoke.
- `package-lock.json` - Locks the approved Phase 1 npm dependency graph.
- `tsconfig.json` - Strict NodeNext ESM TypeScript configuration.
- `scripts/smoke-mcp.ts` - SDK client smoke test for `/mcp`, `search`, structured output, and progress.
- `test/search-tool.test.ts` - Search validation, deterministic output, and progress helper tests.
- `test/http.test.ts` - Health endpoint and Host/Origin rejection tests.
- `src/config.ts` - Runtime env parsing and validation for host, port, result limits, hosts, and origins.
- `src/mcp/progress.ts` - `SEARCH_START` progress stage and request-scoped notification helper.
- `src/mcp/tools/search.ts` - Deterministic search schema, result builder, and MCP tool registration.
- `src/mcp/server.ts` - `websearch-mcp` MCP server factory registering only the Phase 1 search tool.
- `src/http.ts` - Express app, `/healthz`, `/mcp`, Host/Origin middleware, and Streamable HTTP transport wiring.
- `src/index.ts` - Process entrypoint, config load, listen, and shutdown signal handling.

## Decisions Made

- Used stateless `StreamableHTTPServerTransport` so each MCP HTTP request can be handled without session storage in Phase 1.
- Kept Host/Origin validation in local middleware instead of relying only on SDK options, so configured hostnames can be normalized without requiring port-specific allowlist entries.
- Updated `npm start` to `dist/src/index.js` because the current TypeScript build emits source under `dist/src` while also compiling tests and scripts.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added generated-output ignores**
- **Found during:** Task 1
- **Issue:** `npm install` created untracked `node_modules/`; later build created `dist/`.
- **Fix:** Added `.gitignore` entries for `node_modules/` and `dist/`.
- **Files modified:** `.gitignore`
- **Verification:** `git status --short --ignored` shows both as ignored.
- **Committed in:** `69e790d`

**2. [Rule 1 - Bug] Adjusted TypeScript strict option for SDK compatibility**
- **Found during:** Task 2
- **Issue:** `exactOptionalPropertyTypes` caused MCP SDK v1.29.0 transport declarations and request extras to fail typecheck.
- **Fix:** Removed `exactOptionalPropertyTypes` while keeping `strict` and `noUncheckedIndexedAccess`; added Node ambient types.
- **Files modified:** `tsconfig.json`
- **Verification:** `npm run typecheck` passed.
- **Committed in:** `2e48d4b`

**3. [Rule 1 - Bug] Fixed compiled start entrypoint**
- **Found during:** Task 3 smoke verification
- **Issue:** `npm start` pointed to `dist/index.js`, but TypeScript emits `src/index.ts` as `dist/src/index.js`.
- **Fix:** Updated `npm start` to `node dist/src/index.js`.
- **Files modified:** `package.json`
- **Verification:** Health and MCP smoke command passed against `npm start`.
- **Committed in:** `e1680b9`

**4. [Rule 1 - Bug] Corrected smoke success assertion**
- **Found during:** Task 3 smoke verification
- **Issue:** Successful SDK tool results omit `isError` instead of returning `false`.
- **Fix:** Changed the smoke assertion to reject only explicit `isError === true`.
- **Files modified:** `scripts/smoke-mcp.ts`
- **Verification:** `MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp` passed.
- **Committed in:** `e1680b9`

---

**Total deviations:** 4 auto-fixed (2 bugs, 2 blocking/correctness fixes)
**Impact on plan:** All fixes were required for reliable local execution and did not add out-of-scope transports, upstream services, auth, DB, browser UI, or external integrations.

## Issues Encountered

- `fetch` did not reliably spoof the Host header in the HTTP unit test, so the test now uses `node:http.request` for that specific assertion.
- The SDK progress callback reports progress details without echoing the opaque progress token; the smoke script asserts the observable `SEARCH_START` stage/message instead.

## Verification Results

- `npm test` - passed, 10 tests.
- `npm run typecheck` - passed.
- `npm run build` - passed.
- `WEBSEARCH_MCP_HOST=127.0.0.1 WEBSEARCH_MCP_PORT=3000 npm start` plus `curl -fsS http://127.0.0.1:3000/healthz` - passed.
- `MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp` - passed and observed `SEARCH_START`.
- `rg -n "stdio|SseServerTransport|legacy SSE|crawl4ai|SearXNG|OpenAI|OPENAI_API_KEY|vitest" src scripts test package.json tsconfig.json` - no matches.
- Invalid Host and Origin requests to `/mcp` returned `403`.

## Known Stubs

- `src/mcp/tools/search.ts` returns deterministic local results with `meta.upstream: "none"`. This is intentional for Phase 1 and is replaced by later SearXNG/crawl4ai/OpenAI phases.

## Threat Flags

None - the new `/mcp` local trust boundary and Host/Origin mitigations were already covered by the plan threat model.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plan 01-02 can add Docker Compose, `.env.example`, README setup, and Dockerized smoke verification on top of the working local process runtime.

## Self-Check: PASSED

- Created files exist: package/config, tests, source files, smoke script, and this summary.
- Task commits exist: `69e790d`, `987fd52`, `2e48d4b`, `9553aa2`, `e1680b9`.

---
*Phase: 01-mcp-runtime-foundation*
*Completed: 2026-05-27*
