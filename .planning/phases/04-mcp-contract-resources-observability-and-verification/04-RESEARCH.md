---
phase: 04-mcp-contract-resources-observability-and-verification
type: research
generated: 2026-05-28
inputs:
  - .planning/phases/04-mcp-contract-resources-observability-and-verification/04-CONTEXT.md
  - .planning/phases/04-mcp-contract-resources-observability-and-verification/04-AI-SPEC.md
  - node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts
  - node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.d.ts
  - node_modules/@modelcontextprotocol/sdk/dist/esm/types.js
---

# Phase 04 Research: MCP Contract, Resources, Observability, and Verification

## Research Question

What needs to be known to plan Phase 4 well: stable MCP resources/prompts, progress notifications, typed errors, structured logs, and verification around the existing AI search pipeline?

## Current Code Shape

- `src/mcp/server.ts` creates an `McpServer` and currently registers only `search`.
- `src/mcp/tools/search.ts` registers the `search` tool, emits `SEARCH_START`, calls the injected pipeline, and returns both JSON text content and `structuredContent`.
- `src/mcp/progress.ts` has a single `ProgressStage.SearchStart` enum and `notifySearchStart` helper. It already no-ops when `_meta.progressToken` is absent.
- `src/search/pipeline.ts` owns search, rerank, crawl, cleanup, fallback, and final `SearchPipelineResponse` assembly.
- `src/search/types.ts` is the current schema source for results, metadata, counts, crawl status, cleanup status, and response status.
- `src/prompts/rerank.ts`, `src/prompts/cleanup.ts`, `src/search/rerank-schema.ts`, and `src/search/cleanup-schema.ts` are the active prompt/schema sources for MCP prompt resources.
- `scripts/smoke-mcp.ts` already exercises the Streamable HTTP MCP client path, lists tools, calls `search`, checks structured output, and observes progress.

## MCP SDK Findings

The installed SDK is `@modelcontextprotocol/sdk@1.29.0`.

### Resources

- `McpServer.registerResource(name, uriOrTemplate, config, readCallback)` registers static resources when `uriOrTemplate` is a string.
- `ResourceMetadata` supports fields such as `title`, `description`, and `mimeType`.
- A read callback returns `ReadResourceResult` with `contents: [{ uri, mimeType, text }]` for text resources.
- Client support exists through `client.listResources()` and `client.readResource({ uri })`.
- Use static `websearch://...` URIs for this phase. Resource templates are unnecessary.

### Prompts

- `McpServer.registerPrompt(name, { title, description, argsSchema }, callback)` registers MCP prompts.
- A callback returns `GetPromptResult` with `description` and `messages`.
- Prompt messages can contain text blocks. This is suitable for returning Markdown/JSON text that describes active prompt contracts.
- Client support exists through `client.listPrompts()` and `client.getPrompt({ name })`.

### Tool Errors

- MCP SDK exports `McpError` and `ErrorCode`.
- JSON-RPC errors support `error.data`.
- SDK comments note that ordinary tool execution errors can be reported inside tool results with `isError: true`, while exceptional conditions can be protocol errors. Phase 4 user decision overrides the ordinary path for pipeline execution failures: use JSON-RPC errors with typed `data`.
- Plan should introduce a small adapter rather than throwing arbitrary source errors through the tool.

### Progress

- Existing progress notifications use method `notifications/progress`.
- The current shape is:
  - `params.progressToken`
  - `params.progress`
  - `params.total`
  - `params.message`
  - `params._meta.stage`
- Phase 4 should extend this helper to support a fixed stage order and aggregate `_meta.counts`.

## Recommended Technical Approach

### Progress Pipeline

Introduce a typed progress observer that the pipeline can call at stage boundaries:

- `SEARCH_START`
- `SEARCH_RESULTS`
- `RERANK_COMPLETE`
- `CRAWL_COMPLETE`
- `CLEANUP_COMPLETE`
- `SEARCH_COMPLETE`
- `SEARCH_FAILED`

Use a fixed total of 6 for success stages. `SEARCH_FAILED` should emit the stage that failed, stable error code, retryable flag, and safe message in `_meta`.

Keep progress emission in `src/mcp/progress.ts`. Pass a callback/observer from `registerSearchTool` into `createSearchPipeline` rather than importing MCP SDK types into search modules.

### Typed Error Mapping

Create `src/mcp/errors.ts` with:

- `WebsearchErrorCode` stable enum/string union.
- `WebsearchErrorStage` string union for `search`, `rerank`, `crawl`, `cleanup`, `config`, `privacy`, `rate_limit`, `unknown`.
- `toMcpError(error, fallbackStage)` returning an `McpError` with `ErrorCode.InternalError` or an implementation-specific JSON-RPC code and `data: { errorCode, stage, retryable, safeMessage }`.

Map existing custom errors:

- `RerankConfigurationError` -> `RERANK_CONFIG_ERROR`, stage `rerank`, retryable false.
- `RerankModelError` -> `RERANK_MODEL_ERROR`, stage `rerank`, retryable true for timeout/transient text only if locally classified.
- `RerankInvariantError` -> `RERANK_OUTPUT_INVALID`, stage `rerank`, retryable false.
- `CleanupConfigurationError` -> `CLEANUP_CONFIG_ERROR`, stage `cleanup`, retryable false.
- `CleanupModelError` -> `CLEANUP_MODEL_ERROR`, stage `cleanup`, retryable true for timeout/transient text only if locally classified.
- `CleanupInvariantError` -> `CLEANUP_OUTPUT_INVALID`, stage `cleanup`, retryable false.
- local rate limit -> `RATE_LIMITED`, stage `rate_limit`, retryable true.
- privacy rotation failure -> `PRIVACY_ROTATION_ERROR`, stage `privacy`, retryable false.
- SearXNG/crawl unknowns -> `SEARCH_BACKEND_ERROR` or `CRAWL_BACKEND_ERROR` with safe message.

Partial and empty results from completed pipeline runs are not errors.

### MCP Resources and Prompts

Create `src/mcp/resources.ts` and `src/mcp/prompts.ts`.

Resources:

- `websearch://progress` — JSON object documenting enum values, fixed order, numeric progress policy, `_meta` fields, `SEARCH_COMPLETE`, and `SEARCH_FAILED`.
- `websearch://prompts/rerank` — JSON object with prompt name, `modelEnvVar`, `developerInstructions`, schema notes, validation constraints, and safety boundary.
- `websearch://prompts/cleanup` — same shape for cleanup.

Prompts:

- `rerank` — returns a prompt contract message containing the active rerank developer instructions plus schema/validation notes.
- `cleanup` — returns a prompt contract message containing active cleanup instructions plus schema/validation notes.

The resource and prompt payloads should be derived from active source imports, not duplicated stale copies.

### Structured Logs

Create `src/mcp/logging.ts` or `src/observability/logger.ts`.

Use JSON lines on stdout/stderr via `console.log(JSON.stringify(event))` unless an existing logger is introduced later. Required fields:

- `event`
- `requestId`
- `stage`
- `status`
- `durationMs`
- `queryHash`
- `requested`
- `returned`
- stage durations and aggregate counts when available
- `errorCode` for failures

Do not log raw query, raw page content, cleaned excerpts, API keys, or raw provider messages.

Query hash can use Node `crypto.createHash("sha256").update(query).digest("hex").slice(0, 16)`.

### Verification

Unit tests should cover:

- progress order, fixed totals, aggregate `_meta.counts`, final `SEARCH_COMPLETE`, final `SEARCH_FAILED`, and no-progress-token no-op.
- `toMcpError` mappings for rerank, cleanup, rate-limit/privacy/search/crawl representative failures.
- resources list/read and payload JSON parseability.
- prompts list/get and active prompt text inclusion.
- structured log redaction: raw query/content strings absent, query hash present.
- search response contract after any allowed small schema cleanup.

Smoke script should cover:

- `client.listTools()` includes `search`.
- `client.callTool()` returns structured search response and progress events including `SEARCH_START` and `SEARCH_COMPLETE`.
- `client.listResources()` includes `websearch://progress`, `websearch://prompts/rerank`, `websearch://prompts/cleanup`.
- `client.readResource()` can parse all three JSON resources.
- `client.listPrompts()` includes `rerank` and `cleanup`.
- `client.getPrompt()` can retrieve both.
- one deterministic typed error path can be triggered without relying on external OpenAI/SearXNG credentials.

The typed-error smoke path may use a test-only environment flag or a controlled config omission only if it is clearly isolated from normal runtime. Prefer a deterministic path that starts the app with missing OpenAI model config and verifies the MCP client sees typed JSON-RPC error data.

## Validation Architecture

| Gate | Command | What It Proves |
|------|---------|----------------|
| Unit contracts | `npm test` | progress/errors/resources/prompts/logging fixtures pass with existing suite. |
| Type safety | `npm run typecheck` | new MCP resource/prompt/error/logging types compile. |
| Build | `npm run build` | production JS emits successfully. |
| Compose config | `docker compose config >/tmp/websearch-compose-phase4.yml` | Docker stack remains valid after docs/env changes. |
| MCP smoke | `MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp` | real Streamable HTTP MCP client observes tool/resources/prompts/progress/typed error contract. |
| Redaction scan | `rg -n "raw_markdown|markdownWithCitations|cleanedHtml|OPENAI_API_KEY|query:" src scripts test README.md` with allowlist | raw content/secrets/query text are not logged or documented unsafely. |
| Safety framing scan | existing proxy/VPN/Tor/evasion/bypass/paywall/CAPTCHA scan | no unsafe proxy/bypass framing regresses. |

## Plan Implications

Recommended plan split:

1. **Progress, typed errors, and search response contract** — search tool/pipeline contract surface.
2. **MCP resources, prompt resources, and docs** — `websearch://` resources and `rerank`/`cleanup` prompts.
3. **Structured logs and MCP smoke verification** — observability, redaction, smoke client, final README/env verification.

This split allows resources/prompts to be implemented in parallel with progress/errors, then final logs/smoke verification depends on both.

## Risks

- Throwing `McpError` from tool callbacks may need validation against SDK behavior. Add focused tests and smoke coverage.
- Adding progress callbacks into pipeline can tangle MCP concerns with search modules. Keep search modules depending on a local observer type only.
- Resource/prompt contract duplication can drift. Import active prompt text and centralize schema notes.
- Logs can accidentally include query/content through object spreading. Build explicit log event shapes instead of logging request/response objects.

## Research Complete

The installed SDK and existing code support Phase 4 without a new AI framework. Planning should focus on contract stabilization, MCP resource/prompt registration, safe error/log mapping, and smoke verification.
