---
status: complete
phase: 04-mcp-contract-resources-observability-and-verification
source:
  - 04-01-SUMMARY.md
  - 04-02-SUMMARY.md
  - 04-03-SUMMARY.md
  - 04-04-SUMMARY.md
  - 04-05-SUMMARY.md
started: 2026-05-28T07:29:20Z
updated: 2026-05-28T07:52:32Z
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: From a clean terminal, rebuild and start the local stack with `docker compose up --build`. The MCP server should boot without startup errors, SearXNG and crawl4ai should be reachable through the Docker network, `/healthz` should report `contractVersion: "v1"` and tools `["search","contract"]`, and the MCP endpoint should accept a local client connection.
result: pass

### 2. Access Search Contract
expected: As a developer integrating with the MCP server, call the `search` tool with a normal query and requested count. The client should receive `schemaVersion: "v1"`, `status`, `query`, `count`, ranked clean `results`, selected `crawlCandidates` or crawl metadata, `meta`, and ordered progress ending in `SEARCH_COMPLETE`. If cleanup model-call failures occur after search/rerank/crawl, the response should still complete as `partial` or `empty` with `cleanup_failed` metadata rather than returning `CLEANUP_MODEL_ERROR`.
result: issue
reported: "Calling `search` with `{ \"query\": \"Jacques Cogal\", \"n\": 5 }` no longer returned `CLEANUP_MODEL_ERROR`; it returned `schemaVersion: \"v1\"`, `status: \"empty\"`, `count: 0`, `results: []`, and progress ending in `SEARCH_COMPLETE`. However, every crawl failed with `failureReason: \"http_error\"` and `error: \"crawl4ai crawl failed with HTTP 405\"`, so no clean ranked result was returned for the normal search."
severity: blocker

### 3. Access Contract, Resources, And Prompt Templates
expected: As an MCP client, list tools, resources, and prompts where the client supports them. The client should see `search` and `contract` in `tools/list`; calling `contract` should expose the v1 methods, `websearch://progress`, `websearch://prompts/rerank`, `websearch://prompts/cleanup`, prompt names `rerank` and `cleanup`, progress stages, typed error fields, and the safety boundary. Clients that surface resources/prompts should also be able to read the three resources and get both prompt contracts.
result: skipped
reason: "User asked to skip the remaining tests for now because these tests previously passed; focus is fixing Test 2."

### 4. Observe Typed Errors And Redaction-Safe Logs
expected: Run `npm run smoke:mcp:typed-error`. The command should build the project, start a managed temporary MCP server, trigger a deterministic failed search, and report typed error data with `schemaVersion: "v1"`, `status: "error"`, `errorCode`, `stage`, `retryable`, and `safeMessage`, plus progress containing `SEARCH_FAILED`. Logs should expose request ID, stage, status, durations, counts, and query hash without raw query text, API keys, crawled markdown, or cleaned excerpts.
result: skipped
reason: "User asked to skip the remaining tests for now because these tests previously passed; focus is fixing Test 2."

### 5. Validate Integration Coverage
expected: Run the final verification commands from the README or summary. `npm test`, `npm run typecheck`, `npm run build`, `docker compose config --quiet`, the managed typed-error smoke, the redaction scan, and the unsafe-framing scan should all pass, giving enough evidence to build, debug, and validate the integration reliably.
result: skipped
reason: "User asked to skip the remaining tests for now because these tests previously passed; focus is fixing Test 2."

## Summary

total: 5
passed: 1
issues: 1
pending: 0
skipped: 3
blocked: 0

## Gaps

- truth: "As a developer integrating with the MCP server, call the `search` tool with a normal query and requested count. The client should receive `schemaVersion: \"v1\"`, `status`, `query`, `count`, ranked clean `results`, selected `crawlCandidates` or crawl metadata, `meta`, and ordered progress ending in `SEARCH_COMPLETE`. If cleanup model-call failures occur after search/rerank/crawl, the response should still complete as `partial` or `empty` with `cleanup_failed` metadata rather than returning `CLEANUP_MODEL_ERROR`."
  status: failed
  reason: "User reported: First retest after cleanup degradation returned `schemaVersion: \"v1\"`, `status: \"empty\"`, `count: 0`, `results: []`, and progress ending in `SEARCH_COMPLETE`, but every crawl failed with `failureReason: \"http_error\"` and `error: \"crawl4ai crawl failed with HTTP 405\"`. After fixing the crawl endpoint, a second retest showed 3 successful crawls and 2 crawl HTTP 500 failures, but cleanup still returned `cleanup_failed` for all 5 candidates and no clean ranked result."
  severity: blocker
  test: 2
  root_cause: "Two integration issues blocked the normal search contract. First, the crawl4ai client posted to the configured base service URL `http://crawl4ai:11235` instead of the Docker API crawl endpoint `/crawl`, so the service returned HTTP 405 for every selected candidate. Second, the cleanup structured-output schema used `z.string().url()` for `citationUrl`; OpenAI rejected the generated response format because it contained unsupported `format: \"uri\"`, so cleanup model calls failed even after crawls succeeded."
  artifacts:
    - path: "src/search/crawl4ai-client.ts"
      issue: "Crawl requests used `config.crawl4aiUrl` directly, which defaults to the service root rather than `/crawl`."
    - path: "test/crawl4ai-client.test.ts"
      issue: "Tests accepted root-path POSTs and did not verify the real Docker API endpoint path."
    - path: "src/search/cleanup-schema.ts"
      issue: "`citationUrl: z.string().url()` generated an OpenAI structured-output schema with unsupported `format: \"uri\"`."
    - path: "test/cleanup.test.ts"
      issue: "Cleanup tests did not cover keeping citation URL validation as an invariant instead of a JSON-schema URL format."
  missing:
    - "Resolve a base crawl4ai URL to `/crawl` before posting crawl requests."
    - "Preserve explicit endpoint URLs such as `http://crawl4ai:11235/crawl` for custom configuration."
    - "Add regression tests that assert crawl requests go to `/crawl`."
    - "Remove unsupported URL format from the cleanup structured-output schema."
    - "Keep citation URL correctness enforced by cleanup invariants after parsing."
  remediation:
    status: implemented
    behavior: "The client now appends `/crawl` when `WEBSEARCH_CRAWL4AI_URL` points at the crawl4ai service root, while leaving explicit endpoint paths unchanged. Cleanup `citationUrl` is now a non-empty string in the model schema, and exact URL matching remains enforced by invariant validation."
    retest: "Rebuild with `docker compose up --build`, then rerun Test 2 with `{ \"query\": \"Jacques Cogal\", \"n\": 5 }`."
  debug_session: ".planning/phases/04-mcp-contract-resources-observability-and-verification/04-UAT.md"
