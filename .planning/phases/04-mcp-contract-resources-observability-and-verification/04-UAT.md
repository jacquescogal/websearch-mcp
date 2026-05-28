---
status: ready_for_retest
phase: 04-mcp-contract-resources-observability-and-verification
source:
  - 04-01-SUMMARY.md
  - 04-02-SUMMARY.md
  - 04-03-SUMMARY.md
  - 04-04-SUMMARY.md
started: 2026-05-28T03:46:24Z
updated: 2026-05-28T04:16:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: From a clean terminal, rebuild and start the local stack with `docker compose up --build`. The MCP server should boot without startup errors, SearXNG and crawl4ai should be reachable through the Docker network, `/healthz` should report `contractVersion: "v1"` and tools `["search","contract"]`, and the MCP endpoint should accept a local client connection.
result: pass

### 2. Access Search Contract
expected: As a developer integrating with the MCP server, call the `search` tool with a normal query and requested count. The client should receive `schemaVersion: "v1"`, `status`, `query`, `count`, ranked clean `results`, selected `crawlCandidates` or crawl metadata, `meta`, and ordered progress ending in `SEARCH_COMPLETE`. If those fields are missing, the smoke diagnostics should point to a stale Docker image and `docker compose up --build`.
result: issue
reported: "Calling `search` with `{ \"query\": \"Jacques Cogal\", \"n\": 5 }` returned `{\"schemaVersion\":\"v1\",\"status\":\"error\",\"errorCode\":\"CLEANUP_MODEL_ERROR\",\"stage\":\"cleanup\",\"retryable\":true,\"safeMessage\":\"Cleanup failed; retry later.\"}`. User tried twice and both attempts failed with cleanup model error. Logs show `SEARCH_START`, `SEARCH_RESULTS`, `RERANK_COMPLETE`, then `search.failed` at stage `cleanup` with `errorCode\":\"CLEANUP_MODEL_ERROR\"`."
severity: blocker

### 3. Access Contract, Resources, And Prompt Templates
expected: As an MCP client, list tools, resources, and prompts where the client supports them. The client should see `search` and `contract` in `tools/list`; calling `contract` should expose the v1 methods, `websearch://progress`, `websearch://prompts/rerank`, `websearch://prompts/cleanup`, prompt names `rerank` and `cleanup`, progress stages, typed error fields, and the safety boundary. Clients that surface resources/prompts should also be able to read the three resources and get both prompt contracts.
result: pass

### 4. Observe Typed Errors And Redaction-Safe Logs
expected: Run `npm run smoke:mcp:typed-error`. The command should build the project, start a managed temporary MCP server, trigger a deterministic failed search, and report typed error data with `schemaVersion: "v1"`, `status: "error"`, `errorCode`, `stage`, `retryable`, and `safeMessage`, plus progress containing `SEARCH_FAILED`. Logs should expose request ID, stage, status, durations, counts, and query hash without raw query text, API keys, crawled markdown, or cleaned excerpts.
result: pass

### 5. Validate Integration Coverage
expected: Run the final verification commands from the README or summary. `npm test`, `npm run typecheck`, `npm run build`, `docker compose config >/tmp/websearch-compose-phase4-gap.yml`, the managed typed-error smoke, the redaction scan, and the unsafe-framing scan should all pass, giving enough evidence to build, debug, and validate the integration reliably.
result: pass

## Summary

total: 5
passed: 4
issues: 1
pending: 0
skipped: 0
blocked: 0

## Gaps

- truth: "As a developer integrating with the MCP server, call the `search` tool with a normal query and requested count. The client should receive `schemaVersion: \"v1\"`, `status`, `query`, `count`, ranked clean `results`, selected `crawlCandidates` or crawl metadata, `meta`, and ordered progress ending in `SEARCH_COMPLETE`. If those fields are missing, the smoke diagnostics should point to a stale Docker image and `docker compose up --build`."
  status: failed
  reason: "User reported: Calling `search` with `{ \"query\": \"Jacques Cogal\", \"n\": 5 }` returned `{\"schemaVersion\":\"v1\",\"status\":\"error\",\"errorCode\":\"CLEANUP_MODEL_ERROR\",\"stage\":\"cleanup\",\"retryable\":true,\"safeMessage\":\"Cleanup failed; retry later.\"}`. User tried twice and both attempts failed with cleanup model error. Logs show `SEARCH_START`, `SEARCH_RESULTS`, `RERANK_COMPLETE`, then `search.failed` at stage `cleanup` with `errorCode\":\"CLEANUP_MODEL_ERROR\"`."
  severity: blocker
  test: 2
  root_cause: "The search pipeline treats `CleanupModelError` from the OpenAI cleanup batch as a request-level hard failure. In the observed runtime, search and rerank both completed, but cleanup failed twice, so the tool returned `status: \"error\"` instead of a normal `partial` or `empty` search response with metadata. The code already has a `cleanup_failed` reason code and metadata counters, but it only records that reason when cleanup itself returns a filtered decision; it does not convert cleanup model-call failure into metadata-only filtered candidates or continue fallback crawling."
  artifacts:
    - path: "src/search/pipeline.ts"
      issue: "The cleanup batch call inside `assembleCleanResults` is not isolated; a thrown cleanup model error aborts the whole search."
    - path: "src/search/cleanup.ts"
      issue: "`CleanupModelError` wraps provider/timeouts correctly, but the pipeline has no best-effort handling for retryable cleanup model failures."
    - path: "src/search/types.ts"
      issue: "`cleanup_failed` exists as a cleanup reason code and counts field, but runtime failure handling does not currently populate it for batch cleanup failures."
    - path: "README.md"
      issue: "Docs say model-call failures fail clearly, but UAT expects the normal search contract to remain usable when search/rerank/crawl succeeded and cleanup alone is retryable."
  missing:
    - "Add pipeline behavior for cleanup model-call failures that records affected candidates as `cleanup_failed` filtered metadata without returning uncleaned content."
    - "Continue fallback crawling/cleanup where possible until requested count, selected candidates, or crawl max pages are exhausted."
    - "Return `empty` or `partial` with `SEARCH_COMPLETE` when cleanup failures leave no retained results, while preserving hard errors for missing cleanup configuration and cleanup invariant violations."
    - "Add tests and docs for cleanup model failure degradation so real provider flakiness does not block the search contract UAT."
  remediation:
    status: implemented
    plan: ".planning/phases/04-mcp-contract-resources-observability-and-verification/04-05-PLAN.md"
    behavior: "Retryable cleanup model-call failures are now converted to per-candidate `cleanup_failed` metadata, fallback candidates continue where available, and the search response completes as `partial` or `empty` with `SEARCH_COMPLETE` instead of returning uncleaned content."
    hard_errors_preserved: "Missing cleanup config and cleanup schema/invariant failures still return typed MCP errors with `SEARCH_FAILED`."
    retest: "Rebuild the Docker image with `docker compose up --build`, then rerun Test 2 with a normal `search` call such as `{ \"query\": \"Jacques Cogal\", \"n\": 5 }`."
  debug_session: ".planning/phases/04-mcp-contract-resources-observability-and-verification/04-UAT.md"
