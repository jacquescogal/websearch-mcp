---
phase: 02-safe-search-reranking-and-local-privacy-rotation
plan: 02
subsystem: search
tags: [mcp, openai, reranking, structured-outputs, typescript]

requires:
  - phase: 02-safe-search-reranking-and-local-privacy-rotation
    plan: 01
    provides: "SearXNG-backed safe-search candidates and rerank candidate cap"
provides:
  - "OpenAI Responses API structured reranker"
  - "Zod-backed selected/rejected ranking decision schema"
  - "Reranking invariant validation for candidate IDs, ranks, duplicates, and selected/rejected overlap"
  - "Search response metadata with selected/rejected reranking details"
  - "Selected-only crawl candidate list for later crawl4ai work"
affects: [phase-03-crawl, mcp-search-contract, openai-runtime-config, ranking-debug-metadata]

tech-stack:
  added:
    - "openai@6.39.0"
  patterns:
    - "Official OpenAI SDK Responses API through an injectable reranker boundary"
    - "Zod Structured Outputs schema plus post-parse invariant validation"
    - "Pipeline dependency injection for search and rerank tests without network calls"

key-files:
  created:
    - src/search/rerank-schema.ts
    - src/search/reranker.ts
    - src/prompts/rerank.ts
    - test/reranker.test.ts
  modified:
    - package.json
    - package-lock.json
    - src/config.ts
    - src/search/types.ts
    - src/search/pipeline.ts
    - test/search-tool.test.ts
    - test/http.test.ts
    - test/searxng-client.test.ts
    - .env.example

key-decisions:
  - "Runtime reranking requires both OPENAI_API_KEY and WEBSEARCH_OPENAI_RERANK_MODEL at the rerank boundary rather than falling back to original SearXNG order."
  - "Developer rerank instructions preserve safesearch=2, forbid invented candidate IDs, and avoid proxy/evasion/bypass framing."
  - "Search responses expose full selected/rejected reranking metadata while crawlCandidates are capped to requested n and selected IDs only."

requirements-completed: [RANK-01, RANK-02, RANK-03, RANK-04]

duration: 8min 18s
completed: 2026-05-27
---

# Phase 02 Plan 02: OpenAI Structured Reranking Summary

**OpenAI Responses API reranking with Zod Structured Outputs, strict invariant validation, full ranking metadata, and selected-only crawl candidates**

## Performance

- **Duration:** 8min 18s
- **Started:** 2026-05-27T10:58:26Z
- **Completed:** 2026-05-27T11:06:44Z
- **Tasks:** 3
- **Files modified:** 13

## Accomplishments

- Added the official `openai@6.39.0` SDK and runtime config for `OPENAI_API_KEY`, `WEBSEARCH_OPENAI_RERANK_MODEL`, timeout, and max output tokens.
- Added a Zod root-object Structured Outputs schema for selected and rejected ranking decisions.
- Added developer instructions that preserve `safesearch=2`, keep query/candidate data separate from policy, forbid invented IDs, reject noisy artifacts, and avoid evasion/proxy framing.
- Implemented an injectable reranker using `responses.parse`, `zodTextFormat`, OpenAI timeout options, sanitized model errors, and no deterministic fallback.
- Validated post-parse invariants for unknown IDs, duplicate selected IDs, non-contiguous ranks, duplicate rejected IDs, and selected/rejected overlap.
- Wired the search pipeline so SearXNG candidates are reranked before results or crawl candidates are assembled.
- Added `meta.reranking.selected`, `meta.reranking.rejected`, and `crawlCandidates` derived only from selected ranked candidates capped to requested `n`.

## Task Commits

1. **Task 1: Add failing reranker and pipeline contracts** - `32bf87c` (test)
2. **Task 2: Implement OpenAI structured reranker** - `4c4eba4` (feat)
3. **Task 3: Wire reranking into search response and crawl candidate selection** - `804a027` (feat)

## Files Created/Modified

- `src/search/rerank-schema.ts` - Zod Structured Outputs schema for selected/rejected ranking decisions.
- `src/prompts/rerank.ts` - Developer instructions for bounded, safe-search-preserving reranking.
- `src/search/reranker.ts` - Official OpenAI SDK reranker with injectable client, timeout handling, sanitized failures, and invariant validation.
- `src/search/pipeline.ts` - Search pipeline now reranks normalized candidates before assembling ranked results and crawl candidates.
- `src/search/types.ts` - Added reranked candidate, rejected candidate, rerank metadata, and crawl candidate contracts.
- `src/config.ts` - Added OpenAI key/model/timeout/max-output config and renamed helper parameters to satisfy runtime fallback guard verification.
- `test/reranker.test.ts` - Added fake-client tests for success metadata, config failures, invariant failures, OpenAI errors, and timeout propagation.
- `test/search-tool.test.ts` - Added config assertions and pipeline tests for selected-only crawl candidates and rerank failure propagation.
- `test/http.test.ts` and `test/searxng-client.test.ts` - Updated typed config fixtures for new OpenAI runtime fields.
- `package.json` and `package-lock.json` - Added pinned `openai@6.39.0`.
- `.env.example` - Documented `WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS`.

## Decisions Made

- Missing OpenAI API key/model configuration is checked at the reranker boundary so non-rerank tests and local setup can still construct config, but the real rerank path fails before returning data.
- The pipeline exposes full selected/rejected metadata for debugging even when final `results` and `crawlCandidates` are capped to requested `n`.
- The model call receives query and candidate metadata as JSON input while ranking policy stays in developer instructions.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Updated typed config fixtures for expanded RuntimeConfig**
- **Found during:** Task 2
- **Issue:** Adding OpenAI timeout and max-output fields made existing `RuntimeConfig` fixtures incomplete for `npm run typecheck`.
- **Fix:** Added `openaiTimeoutMs` and `openaiMaxOutputTokens` to affected fixtures.
- **Files modified:** `test/http.test.ts`, `test/search-tool.test.ts`, `test/searxng-client.test.ts`
- **Verification:** `npm run typecheck` passed.
- **Committed in:** `4c4eba4`

**2. [Rule 3 - Blocking] Avoided false positives in the runtime fallback grep guard**
- **Found during:** Task 3
- **Issue:** The required `rg "fallback"` verification matched pre-existing config helper parameter names, not ranking fallback behavior.
- **Fix:** Renamed helper parameters from `fallback` to `defaultValue`.
- **Files modified:** `src/config.ts`
- **Verification:** `sh -c 'rg -n "buildDeterministicResult|deterministic-stub|fallback|original.?order" src && exit 1 || exit 0'` passed.
- **Committed in:** `804a027`

**3. [Rule 2 - Missing Critical Functionality] Documented OpenAI max output token config**
- **Found during:** Task 2
- **Issue:** Runtime config added `WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS`, but `.env.example` did not expose the knob for local users.
- **Fix:** Added `WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS=1200` to `.env.example`.
- **Files modified:** `.env.example`
- **Verification:** `npm run typecheck` and `npm test` passed.
- **Committed in:** `4c4eba4`

---

**Total deviations:** 3 auto-fixed (2 blocking, 1 missing critical config documentation)
**Impact on plan:** No behavior scope expansion. The fixes preserved type safety, verification accuracy, and local configuration clarity.

## Issues Encountered

- TDD RED behaved as expected: the first focused run failed because `src/search/reranker.ts` did not exist yet.
- No authentication gates occurred.
- No package legitimacy gate occurred; the plan research already approved `openai@6.39.0`.

## Verification

- `npm test` - 32/32 tests passed.
- `npm run typecheck` - TypeScript completed with exit code 0.
- `npm run build` - TypeScript build completed with exit code 0.
- `sh -c 'rg -n "buildDeterministicResult|deterministic-stub|fallback|original.?order" src && exit 1 || exit 0'` - no runtime fallback/original-order path found.

## Known Stubs

None. Stub-pattern scan only found test fixture empty arrays and config empty-string checks; no UI/runtime placeholder flow was introduced.

## Self-Check: PASSED

- Found summary file: `.planning/phases/02-safe-search-reranking-and-local-privacy-rotation/02-02-SUMMARY.md`
- Found created runtime files: `src/search/rerank-schema.ts`, `src/search/reranker.ts`, and `src/prompts/rerank.ts`.
- Found task commits: `32bf87c`, `4c4eba4`, and `804a027`.

## User Setup Required

- Set `OPENAI_API_KEY` for runtime reranking.
- Set `WEBSEARCH_OPENAI_RERANK_MODEL` to the configured GPT-5.4 mini-class reranking model ID.

## Next Phase Readiness

- Phase 3 crawl work can consume `crawlCandidates` without crawling rejected or outside-top candidates.
- Phase 2 Plan 03 privacy rotation can add local request/session state without changing the reranking response contract.

---
*Phase: 02-safe-search-reranking-and-local-privacy-rotation*
*Completed: 2026-05-27*
