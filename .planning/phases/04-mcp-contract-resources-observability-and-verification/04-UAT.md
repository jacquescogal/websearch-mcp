---
status: partial
phase: 04-mcp-contract-resources-observability-and-verification
source:
  - 04-01-SUMMARY.md
  - 04-02-SUMMARY.md
  - 04-03-SUMMARY.md
started: 2026-05-28T02:22:23Z
updated: 2026-05-28T02:29:58Z
---

## Current Test

[testing paused - 1 blocked item, 4 pending items]

## Tests

### 1. Cold Start Smoke Test
expected: From a clean terminal, start the local stack and run the documented health or smoke check. The MCP server should boot without startup errors, SearXNG and crawl4ai should be reachable through the Docker network, and the MCP endpoint should accept a local client connection.
result: blocked
blocked_by: server
reason: "Docker Compose started the MCP server and SearXNG, but crawl4ai repeatedly failed application startup with `OSError: [Errno 28] No space left on device: '/home/appuser/.crawl4ai/cache'` before eventually reporting startup complete. The expected cold-start behavior requires no startup errors."

### 2. Access Search Contract
expected: As a developer integrating with the MCP server, call the `search` tool with a normal query and requested count. The client should receive `schemaVersion: "v1"`, `status`, `query`, `count`, ranked clean `results`, selected `crawlCandidates`, `meta`, and ordered progress ending in `SEARCH_COMPLETE`.
result: [pending]

### 3. Access Resources And Prompt Templates
expected: As an MCP client, list resources and prompts. The client should see and read `websearch://progress`, `websearch://prompts/rerank`, and `websearch://prompts/cleanup`, and should get the active `rerank` and `cleanup` prompt contracts.
result: [pending]

### 4. Observe Typed Errors And Redaction-Safe Logs
expected: Trigger the documented typed-error smoke path. The client should receive typed error data with `errorCode`, `stage`, `retryable`, and `safeMessage`, while logs expose request ID, stage, status, durations, counts, and query hash without raw query text, API keys, crawled markdown, or cleaned excerpts.
result: [pending]

### 5. Validate Integration Coverage
expected: Run the final verification commands from the README. Tests, typecheck, build, Docker Compose config, README contract checks, redaction scan, and unsafe-framing scan should all pass, giving enough evidence to build, debug, and validate the integration reliably.
result: [pending]

## Summary

total: 5
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 1

## Gaps

[none yet]
