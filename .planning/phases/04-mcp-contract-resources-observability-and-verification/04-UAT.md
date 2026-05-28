---
status: complete
phase: 04-mcp-contract-resources-observability-and-verification
source:
  - 04-01-SUMMARY.md
  - 04-02-SUMMARY.md
  - 04-03-SUMMARY.md
  - 04-04-SUMMARY.md
started: 2026-05-28T03:46:24Z
updated: 2026-05-28T04:05:00Z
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
  root_cause: ""
  artifacts: []
  missing: []
  debug_session: ""
