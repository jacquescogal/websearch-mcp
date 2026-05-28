---
status: diagnosed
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
  root_cause: "The observed search payload matches the earlier rerank-only response shape, not the current Phase 4 pipeline response. The current source returns `schemaVersion: \"v1\"`, `status`, cleanup/crawl metadata, and `structuredContent`, so the most likely integration failure is a stale Docker image or stale running server started with `docker-compose up` instead of rebuilding with `docker compose up --build`. The smoke client also does not expose a build/version guard that would make stale-runtime diagnosis obvious."
  artifacts:
    - path: "Dockerfile"
      issue: "Runtime image copies compiled `dist` at image build time, so source changes are not present unless the image is rebuilt."
    - path: "README.md"
      issue: "Quick start says `docker compose up --build`, but smoke/test diagnostics do not verify the running server build is fresh."
    - path: "scripts/smoke-mcp.ts"
      issue: "Smoke verifies schema when it runs, but it does not report a server build ID or make stale container/runtime mismatch obvious."
  missing:
    - "Add a server build/version diagnostic to `/healthz`, startup logs, or smoke output."
    - "Add smoke/readme checks that make stale Docker images obvious and instruct `docker compose up --build` when the contract shape is old."
  debug_session: ".planning/phases/04-mcp-contract-resources-observability-and-verification/04-UAT.md"
- truth: "Trigger the documented typed-error smoke path. The client should receive typed error data with `errorCode`, `stage`, `retryable`, and `safeMessage`, while logs expose request ID, stage, status, durations, counts, and query hash without raw query text, API keys, crawled markdown, or cleaned excerpts."
  status: failed
  reason: "User reported: `MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp:typed-error` failed with `AssertionError [ERR_ASSERTION]: Expected typed MCP error, but search succeeded`."
  severity: major
  test: 4
  root_cause: "The typed-error smoke command only asserts that the server returns a typed error; it does not force the running server into an error condition. When the server is healthy and fully configured, `npm run smoke:mcp:typed-error` can fail with `Expected typed MCP error, but search succeeded`. The documented trigger depends on manually restarting the server with missing model config, which is easy to miss and not deterministic enough for UAT."
  artifacts:
    - path: "scripts/smoke-mcp.ts"
      issue: "Typed-error mode depends on external server misconfiguration and cannot force a deterministic failure by itself."
    - path: "README.md"
      issue: "Typed-error smoke instructions include the command but do not make the server-side prerequisite hard to miss or self-contained."
    - path: "package.json"
      issue: "`smoke:mcp:typed-error` sounds self-contained but actually depends on a separately misconfigured running server."
  missing:
    - "Make typed-error smoke deterministic, preferably by launching or targeting a temporary MCP server with a deliberately unreachable SearXNG URL or missing model config."
    - "If a managed server is not feasible, add explicit preflight diagnostics that explain why a successful search means the typed-error prerequisite was not met."
  debug_session: ".planning/phases/04-mcp-contract-resources-observability-and-verification/04-UAT.md"
- truth: "As an MCP client, list resources and prompts. The client should see and read `websearch://progress`, `websearch://prompts/rerank`, and `websearch://prompts/cleanup`, and should get the active `rerank` and `cleanup` prompt contracts."
  status: failed
  reason: "User reported: client connection logs show `Connection state: Running` and `Discovered 1 tools`, but resources and prompts are not visible. User asked whether the server exposes `tools/list`, `tools/call`, `prompts/list`, `prompts/get`, `resources/list`, and `resources/read`."
  severity: major
  test: 3
  root_cause: "The server registers resources and prompts in source, but the user's integration surface only reported tool discovery (`Discovered 1 tools`). Some MCP clients expose tools while hiding or not surfacing resources/prompts in the normal agent UI. Phase 4 currently has no tool-visible fallback for clients that cannot directly call `resources/list`, `resources/read`, `prompts/list`, or `prompts/get`."
  artifacts:
    - path: "src/mcp/resources.ts"
      issue: "Resources exist, but only clients that surface MCP resource APIs can discover them."
    - path: "src/mcp/prompts.ts"
      issue: "Prompts exist, but only clients that surface MCP prompt APIs can discover them."
    - path: "src/mcp/server.ts"
      issue: "Only one tool is registered, so tool-only clients cannot inspect the contract through `tools/list`/`tools/call`."
  missing:
    - "Add a tool-visible contract/diagnostics tool that returns the progress contract, prompt contracts, resource URIs, prompt names, and expected MCP methods."
    - "Update smoke tests and README to verify both resource/prompt APIs and the tool-visible fallback for clients that only expose tools."
  debug_session: ".planning/phases/04-mcp-contract-resources-observability-and-verification/04-UAT.md"
