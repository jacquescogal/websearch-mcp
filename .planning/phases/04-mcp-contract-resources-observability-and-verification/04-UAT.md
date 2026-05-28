---
status: complete
phase: 04-mcp-contract-resources-observability-and-verification
source:
  - 04-01-SUMMARY.md
  - 04-02-SUMMARY.md
  - 04-03-SUMMARY.md
started: 2026-05-28T02:22:23Z
updated: 2026-05-28T02:53:32Z
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: From a clean terminal, start the local stack and run the documented health or smoke check. The MCP server should boot without startup errors, SearXNG and crawl4ai should be reachable through the Docker network, and the MCP endpoint should accept a local client connection.
result: pass

### 2. Access Search Contract
expected: As a developer integrating with the MCP server, call the `search` tool with a normal query and requested count. The client should receive `schemaVersion: "v1"`, `status`, `query`, `count`, ranked clean `results`, selected `crawlCandidates`, `meta`, and ordered progress ending in `SEARCH_COMPLETE`.
result: issue
reported: "The `search` call for `{ \"query\": \"jacques cogal\", \"n\": 5 }` returned relevant ranked results, crawlCandidates, and meta.reranking data, but the shown client-visible payload did not include `schemaVersion: \"v1\"`, `status`, cleaned content fields, or evidence that progress ended in `SEARCH_COMPLETE`."
severity: major

### 3. Access Resources And Prompt Templates
expected: As an MCP client, list resources and prompts. The client should see and read `websearch://progress`, `websearch://prompts/rerank`, and `websearch://prompts/cleanup`, and should get the active `rerank` and `cleanup` prompt contracts.
result: issue
reported: "Client connection logs show `Connection state: Running` and `Discovered 1 tools`, but the user does not see resources or prompts. User asked whether the server exposes `tools/list`, `tools/call`, `prompts/list`, `prompts/get`, `resources/list`, and `resources/read`."
severity: major

### 4. Observe Typed Errors And Redaction-Safe Logs
expected: Trigger the documented typed-error smoke path. The client should receive typed error data with `errorCode`, `stage`, `retryable`, and `safeMessage`, while logs expose request ID, stage, status, durations, counts, and query hash without raw query text, API keys, crawled markdown, or cleaned excerpts.
result: issue
reported: "`MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp:typed-error` failed with `AssertionError [ERR_ASSERTION]: Expected typed MCP error, but search succeeded`."
severity: major

### 5. Validate Integration Coverage
expected: Run the final verification commands from the README. Tests, typecheck, build, Docker Compose config, README contract checks, redaction scan, and unsafe-framing scan should all pass, giving enough evidence to build, debug, and validate the integration reliably.
result: pass

## Summary

total: 5
passed: 2
issues: 3
pending: 0
skipped: 0
blocked: 0

## Gaps

- truth: "As a developer integrating with the MCP server, call the `search` tool with a normal query and requested count. The client should receive `schemaVersion: \"v1\"`, `status`, `query`, `count`, ranked clean `results`, selected `crawlCandidates`, `meta`, and ordered progress ending in `SEARCH_COMPLETE`."
  status: failed
  reason: "User reported: the `search` call for `{ \"query\": \"jacques cogal\", \"n\": 5 }` returned relevant ranked results, crawlCandidates, and meta.reranking data, but the shown client-visible payload did not include `schemaVersion: \"v1\"`, `status`, cleaned content fields, or evidence that progress ended in `SEARCH_COMPLETE`."
  severity: major
  test: 2
  root_cause: ""
  artifacts: []
  missing: []
  debug_session: ""
- truth: "Trigger the documented typed-error smoke path. The client should receive typed error data with `errorCode`, `stage`, `retryable`, and `safeMessage`, while logs expose request ID, stage, status, durations, counts, and query hash without raw query text, API keys, crawled markdown, or cleaned excerpts."
  status: failed
  reason: "User reported: `MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp:typed-error` failed with `AssertionError [ERR_ASSERTION]: Expected typed MCP error, but search succeeded`."
  severity: major
  test: 4
  root_cause: ""
  artifacts: []
  missing: []
  debug_session: ""
- truth: "As an MCP client, list resources and prompts. The client should see and read `websearch://progress`, `websearch://prompts/rerank`, and `websearch://prompts/cleanup`, and should get the active `rerank` and `cleanup` prompt contracts."
  status: failed
  reason: "User reported: client connection logs show `Connection state: Running` and `Discovered 1 tools`, but resources and prompts are not visible. User asked whether the server exposes `tools/list`, `tools/call`, `prompts/list`, `prompts/get`, `resources/list`, and `resources/read`."
  severity: major
  test: 3
  root_cause: ""
  artifacts: []
  missing: []
  debug_session: ""
