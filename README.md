# Websearch MCP

Local-first Streamable HTTP MCP service for web search workflows. The runtime provides a Dockerized MCP server, SearXNG-backed strict-safe search, crawl4ai page scraping, OpenAI structured reranking, model-based cleanup, a tool-visible v1 contract, and hourly local privacy rotation.

The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions. It is a local MCP server intended to return relevant web evidence through bounded, transparent request pipelines.

## Prerequisites

- Docker with Docker Compose v2
- Node.js 24 and npm for the host-side smoke client

## Run With Docker

```bash
cp .env.example .env
docker compose up --build
```

The main Compose service is named `mcp-server`. Host access is published to `127.0.0.1` by default, while other containers on the same Compose network can reach the service by its service name. Compose also starts the local `searxng` service used by search and the internal `crawl4ai` service used for page scraping.

Check the non-MCP health endpoint:

```bash
curl -fsS http://127.0.0.1:3000/healthz
```

Expected response:

```json
{"service":"websearch-mcp","status":"healthy","contractVersion":"v1","tools":["search","semantic_search","crawl_url","contract"]}
```

## MCP Endpoint

The MCP endpoint is Streamable HTTP at:

```text
http://127.0.0.1:3000/mcp
```

For another local container in the same Compose project, use:

```text
http://mcp-server:3000/mcp
```

Generic MCP client endpoint example:

```json
{
  "transport": "streamable-http",
  "url": "http://127.0.0.1:3000/mcp"
}
```

`/healthz` is only an HTTP health endpoint. It is not an MCP endpoint.

## Smoke Test

From a clean checkout, install the host smoke-test dependencies after `package-lock.json` is present:

```bash
npm ci
MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp
```

The normal smoke client connects to `/mcp`, lists tools, calls `contract`, calls `search`, checks `schemaVersion: "v1"` and `status` in both text and structured output, verifies `SEARCH_START` and `SEARCH_COMPLETE` progress, reads all `websearch://` resources, and retrieves the `semantic-query`, `rerank`, `cleanup`, and `url-cleanup` prompts. It also verifies that `semantic_search`, `crawl_url`, `QUERY_GENERATED`, and semantic versus classic versus URL tool-choice guidance are discoverable without requiring a live semantic model call.

For the typed-error smoke path, run:

```bash
npm run smoke:mcp:typed-error
```

That command builds the project, starts a temporary local MCP server on `127.0.0.1:31337` with an intentionally unreachable SearXNG URL, calls `search`, and verifies typed error data with `schemaVersion`, `status: "error"`, `errorCode`, `stage`, `retryable`, `safeMessage`, and `SEARCH_FAILED` progress. Override the temporary port with `WEBSEARCH_SMOKE_MANAGED_PORT`.

To test a manually misconfigured running server instead, disable managed mode:

```bash
MCP_URL=http://127.0.0.1:3000/mcp WEBSEARCH_SMOKE_EXPECT_TYPED_ERROR=true WEBSEARCH_SMOKE_MANAGED_TYPED_ERROR=false npm run smoke:mcp
```

If smoke output says `schemaVersion` or `status` is missing, the client is probably connected to a stale Docker image. Stop the stack and rebuild with `docker compose up --build`.

## Search Tool Contract

The MCP server exposes four tools:

- `search`
  - `query`: non-empty string
  - `intent`: optional non-empty string for advanced intent-aware evidence shaping
  - `n`: optional integer result count
  - default result count: `5`
  - maximum result count: `20` by default through `WEBSEARCH_MAX_RESULTS`
- `semantic_search`
  - `intent`: required non-empty natural-language information need
  - `n`: optional integer result count
  - default result count: `5`
  - maximum result count: `20` by default through `WEBSEARCH_MAX_RESULTS`
- `crawl_url`
  - `url`: required absolute public HTTP or HTTPS URL
  - crawls and cleans one known source URL directly
  - does not run search or reranking
  - returns mostly-full Markdown-like `cleanedText` plus crawl and cleanup metadata
- `contract`
  - no arguments
  - returns the stable v1 contract for tool-only clients

Tool choice:

| Tool | Use When | Query Generation | Search | Rerank | Main Output |
| --- | --- | --- | --- | --- | --- |
| `semantic_search` | Natural-language agent task where the server should craft the query. | Runs once | Runs SearXNG | Runs | Search results with snippets, evidence, and semantic metadata |
| `search` | Exact keyword search or client-controlled query execution. | Skipped | Runs SearXNG | Runs | Search results with snippets and evidence |
| `search` with `intent` | Exact query must run unchanged, but evidence should follow a natural-language intent. | Skipped | Runs SearXNG | Runs with intent | Intent-aware snippets and evidence |
| `crawl_url` | Known URL inspection where the client already has the source URL. | Skipped | Skipped | Skipped | Mostly-full Markdown-like `cleanedText` |

Use `semantic_search` as the recommended default for agent-style natural-language tasks. The server converts the intent into one optimized SearXNG query, runs the normal bounded search pipeline, and returns the same response shape as `search` with semantic metadata.

```json
{
  "intent": "Find current MCP progress notification documentation with implementation examples.",
  "n": 5
}
```

Semantic responses include `meta.semantic.intent` and `meta.semantic.generatedQuery`:

```json
{
  "schemaVersion": "v1",
  "status": "complete",
  "query": "MCP progress notifications implementation examples",
  "meta": {
    "semantic": {
      "intent": "Find current MCP progress notification documentation with implementation examples.",
      "generatedQuery": {
        "query": "MCP progress notifications implementation examples",
        "model": "gpt-5.4-mini",
        "rationale": "Targets the named protocol feature and implementation examples."
      }
    }
  }
}
```

Use classic `search` for exact keyword searches, known queries, or client-controlled query execution:

```json
{
  "query": "MCP progress notifications",
  "n": 5
}
```

Advanced clients can call `search({ query, intent, n })` when the exact query must execute unchanged but reranking, cleanup, snippets, and evidence should still follow a natural-language intent. This skips query generation and does not emit `QUERY_GENERATED`.

```json
{
  "query": "site:modelcontextprotocol.io progress notifications",
  "intent": "Find implementation details for MCP progress notifications.",
  "n": 5
}
```

Rejected semantic query candidates are debug-only. Default semantic response metadata exposes only the selected generated query, model, and rationale.

Use `crawl_url` for direct known-source inspection. It validates the URL, crawls it through crawl4ai, removes dirty artifacts such as navigation, scripts, ads, duplicate page chrome, and cookie banners, then returns mostly-full Markdown-like `cleanedText`.

```json
{
  "url": "https://example.com/source"
}
```

`crawl_url` response statuses are `complete`, `partial`, and `empty`. `complete` means crawl and cleanup succeeded with non-empty `cleanedText`. `partial` is reserved for materially incomplete but still useful cleaned page bodies. `empty` means crawl and cleanup completed but no usable page body remained, or the crawl itself failed in a completed empty response. Cleanup model/config/schema failures return typed tool errors instead of raw crawled markdown.

`crawl_url` metadata includes `sourceUrl`, title, crawl status, HTTP status, duration, attempts, cleanup status, cleanup model, removed-artifact filter summary, warnings, and counts such as `crawlAttempted`, `crawlSucceeded`, `crawlFailed`, `crawlRetried`, `cleanupSucceeded`, and `cleanupFailed`.

When the MCP client requests progress for a tool call, the server emits `SEARCH_START` before SearXNG search processing begins.

Runtime search requests always send SearXNG `format=json` and `safesearch=2`. JSON search output must stay enabled in the repo-owned `searxng/settings.yml` for the Compose stack.

OpenAI reranking and cleanup are part of the active Phase 3 path. Set env `OPENAI_API_KEY`, `WEBSEARCH_OPENAI_RERANK_MODEL`, and `WEBSEARCH_OPENAI_NOISE_MODEL` before using real search. Missing OpenAI config fails clearly. Retryable cleanup model-call failures do not return uncleaned content or original SearXNG order; affected candidates are reported as `cleanup_failed` in cleanup metadata and the response may complete as `partial` or `empty`.

The response `status` can be `complete`, `partial`, or `empty`. `complete` means the server returned the requested number of retained clean results. `partial` means at least one retained clean result was returned, but fewer than requested after crawl, cleanup filtering, or retryable cleanup model-call failures. `empty` means no clean result survived the bounded pipeline.

Each result contains the original rank context, source URL, cleaned title, cleaned snippet, an evidence excerpt capped by `WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS`, and source attribution for the crawled page. Response metadata includes search counts, reranking decisions, crawl attempts and failures, cleanup retained and filtered summaries, fallback crawl counts, and optional debug metadata.

The search pipeline first crawls up to the requested result count, then uses additional reranked candidates as fallbacks until it reaches `n`, exhausts selected candidates, or hits `WEBSEARCH_CRAWL_MAX_PAGES`. Pages that fail to crawl, violate crawl restrictions, are filtered by cleanup, or cannot be cleaned because of a retryable cleanup model failure are reported in metadata instead of being returned as clean evidence. Cleanup model-call failures use `cleanup_failed`; cleanup configuration and cleanup schema/invariant failures still return typed tool errors with `SEARCH_FAILED`. Full cleaned debug content is disabled by default; enable `WEBSEARCH_DEBUG_METADATA=true` only for local troubleshooting.

Configured local search rate limits are enforced before outbound SearXNG calls. `WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE` controls refill capacity and `WEBSEARCH_SEARCH_RATE_LIMIT_BURST` controls the in-process burst cap.

Privacy rotation is local-only hourly rotation of the generation ID, session ID, cookie jar abstraction, cache namespace, user-agent profile, and bounded request timing. `WEBSEARCH_PRIVACY_MAX_DELAY_MS` caps the local delay at 1000 ms or less, and `WEBSEARCH_PRIVACY_USER_AGENTS` supplies the local user-agent profile list.

## MCP Resources And Prompts

MCP clients can inspect the stable v1 contract through static JSON resources:

- `websearch://progress` documents the ordered progress enum, fixed `total: 6` sequence, `_meta` count fields, `SEARCH_COMPLETE`, and `SEARCH_FAILED`.
- `websearch://tool-choice` documents when to use `semantic_search`, classic `search`, and advanced `search({ query, intent, n })`.
- `websearch://prompts/semantic-query` documents the active semantic query developer instructions, `WEBSEARCH_OPENAI_QUERY_MODEL`, fallback model behavior, schema notes, and validation constraints.
- `websearch://prompts/rerank` documents the active rerank developer instructions, `WEBSEARCH_OPENAI_RERANK_MODEL`, reason codes, schema notes, and validation constraints.
- `websearch://prompts/cleanup` documents the active cleanup developer instructions, `WEBSEARCH_OPENAI_NOISE_MODEL`, reason codes, schema notes, and validation constraints.
- `websearch://prompts/url-cleanup` documents the active URL cleanup developer instructions, `WEBSEARCH_OPENAI_NOISE_MODEL`, removed-artifact reason codes, mostly-full `cleanedText` schema notes, and validation constraints.

The server also registers MCP prompt contracts named `semantic-query`, `rerank`, `cleanup`, and `url-cleanup`. These prompts expose the same active runtime prompt contracts as human-readable Markdown so MCP clients can review the model instructions and structured-output constraints without reading source files.

Some MCP clients only show `tools/list` and `tools/call` in their UI. For those clients, call the `contract` tool. It returns the same v1 contract surface in `structuredContent`, including available methods (`tools/list`, `tools/call`, `resources/list`, `resources/read`, `prompts/list`, `prompts/get`), tool names, resource URIs, prompt names, progress stages, typed error fields, and the safety boundary.

Resource payloads are JSON objects with `schemaVersion: "v1"`. Human-readable fields use Markdown string values inside the JSON object. The resources and prompts describe only active runtime model prompts; there are no Phase 4 `search` or `crawl` prompt resources.

The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions. Prompt and resource contracts expose instructions and schema notes only; they do not log or expose API keys, raw query text, crawled page content, cleaned excerpts, or logs.

## v1 MCP Contract And Observability

Search tool structured output includes `schemaVersion: "v1"`, `status`, `query`, `count`, `results`, and `meta`. Successful `status` values are `complete`, `partial`, and `empty`; all three are normal completed results.

Classic `search` progress uses a fixed `total: 6` sequence:

1. `SEARCH_START`
2. `SEARCH_RESULTS`
3. `RERANK_COMPLETE`
4. `CRAWL_COMPLETE`
5. `CLEANUP_COMPLETE`
6. `SEARCH_COMPLETE`

`semantic_search` progress uses `total: 7` by inserting `QUERY_GENERATED` before search execution:

1. `SEARCH_START`
2. `QUERY_GENERATED`
3. `SEARCH_RESULTS`
4. `RERANK_COMPLETE`
5. `CRAWL_COMPLETE`
6. `CLEANUP_COMPLETE`
7. `SEARCH_COMPLETE`

`crawl_url` progress uses `total: 4`:

1. `CRAWL_URL_START`
2. `CRAWL_URL_FETCHED`
3. `CRAWL_URL_CLEANED`
4. `CRAWL_URL_COMPLETE`

Search execution failures emit one final `SEARCH_FAILED` progress event. Direct URL failures emit one final `CRAWL_URL_FAILED` progress event. Tool error results include JSON text and `structuredContent` with `schemaVersion: "v1"`, `status: "error"`, `errorCode`, `stage`, `retryable`, and `safeMessage`. The `safeMessage` field is stable client-facing text and does not include raw provider messages. Retryable search cleanup model-call failures that can be represented per candidate are completed responses instead, with `cleanup_failed` metadata and final `SEARCH_COMPLETE`. `crawl_url` cleanup model failures are typed errors and do not return raw uncleaned page text as success.

Structured lifecycle logs are emitted as JSON objects with request ID, stage, status, duration, query hash or URL hash, requested/returned counts, crawl failure counts, cleanup filtered counts, and error code when applicable. Logs do not include raw query text, raw URL strings, crawled markdown, cleanedText, cleaned excerpts, API keys, or raw upstream provider messages.

Final local verification:

```bash
npm test
npm run typecheck
npm run build
docker compose config >/tmp/websearch-compose-phase4.yml
```

## Environment

Copy `.env.example` to `.env` before running Compose. Active Phase 3 variables are:

- `WEBSEARCH_BIND_HOST`
- `WEBSEARCH_MCP_HOST`
- `WEBSEARCH_MCP_PORT`
- `WEBSEARCH_DEFAULT_RESULTS`
- `WEBSEARCH_MAX_RESULTS`
- `WEBSEARCH_ALLOWED_HOSTS`
- `WEBSEARCH_ALLOWED_ORIGINS`
- `WEBSEARCH_SEARXNG_URL`
- `WEBSEARCH_SEARCH_TIMEOUT_MS`
- `WEBSEARCH_RERANK_CANDIDATES`
- `WEBSEARCH_CRAWL4AI_URL`
- `WEBSEARCH_CRAWL_TIMEOUT_MS`
- `WEBSEARCH_CRAWL_CONCURRENCY`
- `WEBSEARCH_CRAWL_MAX_PAGES`
- `OPENAI_API_KEY` (env)
- `WEBSEARCH_OPENAI_QUERY_MODEL`
- `WEBSEARCH_OPENAI_RERANK_MODEL`
- `WEBSEARCH_OPENAI_NOISE_MODEL`
- `WEBSEARCH_OPENAI_TIMEOUT_MS`
- `WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS`
- `WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS`
- `WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS`
- `WEBSEARCH_DEBUG_METADATA`
- `WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE`
- `WEBSEARCH_SEARCH_RATE_LIMIT_BURST`
- `WEBSEARCH_PRIVACY_MAX_DELAY_MS`
- `WEBSEARCH_PRIVACY_USER_AGENTS`

`WEBSEARCH_CRAWL_MAX_PAGES` caps how many pages the pipeline can scrape for one search call, including fallback candidates. `WEBSEARCH_DEBUG_METADATA=false` keeps full cleaned page text out of normal responses.

`.env.example` also reserves future `WEBSEARCH_OPENAI_CONCURRENCY`, `WEBSEARCH_REQUEST_TIMEOUT_MS`, and `WEBSEARCH_PIPELINE_CONCURRENCY` knobs. They are documented for continuity but are not part of the current active runtime contract.

## Current Scope

The service intentionally has no stdio transport, stdio wrapper, or stdio bridge.

The service also intentionally has no legacy SSE endpoint, database, browser UI, or authentication layer. Those concerns are reserved for later phases.

## Stop

```bash
docker compose down
```
