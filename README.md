# Websearch MCP

Websearch MCP is a self-hostable Streamable HTTP MCP server for agent web evidence workflows. It combines SearXNG search, crawl4ai page scraping, OpenAI structured reranking, OpenAI cleanup, typed MCP errors, progress notifications, and privacy-conscious request rotation behind one Docker-launched service.

The project is designed for agent clients that need reliable web evidence without manually stitching together search, crawling, filtering, and result cleanup. It favors bounded execution, transparent metadata, and stable contracts over raw scraping volume.

This service is not a proxy. It does not bypass access controls, paywalls, CAPTCHAs, robots restrictions, or explicit site restrictions.

## What It Demonstrates

- A production-shaped MCP integration using Streamable HTTP, `tools/list`, `tools/call`, `resources/list`, `resources/read`, `prompts/list`, and `prompts/get`.
- A bounded evidence pipeline: strict safe search, reranking before crawl, selected-candidate crawling, model cleanup, partial/empty semantics, and structured result metadata.
- Intent-aware search design: clients can either provide an exact query, provide an exact query plus intent, or let the server generate an optimized query from natural language.
- Direct URL extraction for known sources, separate from search and reranking.
- Operational contracts that are easy for agent clients to debug: ordered progress tokens, redaction-safe lifecycle logs, typed errors, prompt resources, and a tool-visible `contract` fallback.

## Architecture

```text
MCP client
  |
  | Streamable HTTP MCP
  v
Node.js TypeScript MCP server
  |
  | search / semantic_search
  v
SearXNG -> OpenAI rerank -> crawl4ai -> OpenAI cleanup -> clean evidence

  |
  | crawl_url
  v
URL validation -> crawl4ai -> OpenAI URL cleanup -> mostly full cleaned text
```

Key design choices:

- SearXNG is the only search backend.
- crawl4ai is the only page crawling backend.
- `safesearch=2` is hard-forced for search.
- Search defaults to `n=5` and caps at `WEBSEARCH_MAX_RESULTS`, default `20`.
- Reranking happens before crawling to control cost and reduce noise.
- Cleanup never returns raw uncleaned page text as a success fallback.
- Progress and errors are structured for UI and agent runtime integration.
- Privacy-conscious request rotation: session identifiers, cookie jar abstraction, cache namespace, user-agent profile, and bounded request timing rotate hourly.

![alt text](resources/websearch_mcp_evidence_pipeline.png)

## Tools

The server exposes four MCP tools.

| Tool | Use When | Query Generation | Search | Rerank | Main Output |
| --- | --- | --- | --- | --- | --- |
| `search` | The client already knows the exact query to run. | Skipped | Runs SearXNG | Runs | Clean ranked results with snippets and evidence |
| `search` with `intent` | The query must stay fixed, but evidence should follow a natural-language goal. | Skipped | Runs SearXNG | Runs with intent | Intent-aware snippets, evidence, and metadata |
| `semantic_search` | The client has a natural-language information need and wants the server to craft the query. | Runs once | Runs SearXNG | Runs with intent | Clean ranked results plus generated-query metadata |
| `crawl_url` | The client already has a source URL and wants cleaned page text. | Skipped | Skipped | Skipped | Mostly full cleaned Markdown-like text |
| `contract` | The MCP client hides resources or prompts but can call tools. | Skipped | Skipped | Skipped | Tool-visible contract and integration docs |

### Classic Search

Use `search` when the caller wants direct control over the executed query.

```json
{
  "query": "MCP progress notifications",
  "n": 5
}
```

Use optional `intent` when the query must run unchanged but the results should be filtered and summarized for a specific information need.

```json
{
  "query": "site:modelcontextprotocol.io progress notifications",
  "intent": "Find implementation details for MCP progress notifications.",
  "n": 5
}
```

Classic search progress uses a fixed `total: 6` sequence:

1. `SEARCH_START`
2. `SEARCH_RESULTS`
3. `RERANK_COMPLETE`
4. `CRAWL_COMPLETE`
5. `CLEANUP_COMPLETE`
6. `SEARCH_COMPLETE`

<example image: classic search tool call showing a clean ranked result list with snippets, evidence excerpts, source URLs, ranking metadata, crawl metadata, and SEARCH_COMPLETE progress>

![classic_search_flow](resources/classic_search_flow.png)

### Semantic Search

Use `semantic_search` for agent-style natural-language tasks. The server generates one optimized SearXNG query, records the selected generated query in metadata, and keeps the original intent attached through ranking, crawl selection, cleanup, snippet creation, and evidence extraction.

```json
{
  "intent": "Find current MCP progress notification documentation with implementation examples.",
  "n": 5
}
```

Example response shape:

```json
{
  "schemaVersion": "v1",
  "status": "complete",
  "query": "MCP progress notifications implementation examples",
  "results": [
    {
      "rank": 1,
      "title": "Progress - Model Context Protocol",
      "url": "https://example.com/mcp-progress",
      "snippet": "Implementation details for progress notifications...",
      "evidenceExcerpt": "The progress token is supplied by the client..."
    }
  ],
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

`semantic_search` progress uses `total: 7` by inserting `QUERY_GENERATED` before search execution:

1. `SEARCH_START`
2. `QUERY_GENERATED`
3. `SEARCH_RESULTS`
4. `RERANK_COMPLETE`
5. `CRAWL_COMPLETE`
6. `CLEANUP_COMPLETE`
7. `SEARCH_COMPLETE`

Rejected generated-query candidates are debug-only. Normal responses expose the selected generated query, model, and rationale.

<example image: semantic_search flow showing natural-language intent, generated query metadata, QUERY_GENERATED progress, and intent-matched evidence>

![semantic_search_flow](resources/semantic_search_flow.png)

### URL Crawl-Clean

Use `crawl_url` when the caller already knows the source URL and wants cleaned page text rather than search-style snippets.

```json
{
  "url": "https://example.com/source"
}
```

`crawl_url` validates one absolute public HTTP(S) URL, rejects malformed and local/internal targets, crawls through crawl4ai, removes dirty artifacts, and returns mostly full Markdown-like `cleanedText`.

`crawl_url` progress uses `total: 4`:

1. `CRAWL_URL_START`
2. `CRAWL_URL_FETCHED`
3. `CRAWL_URL_CLEANED`
4. `CRAWL_URL_COMPLETE`

Metadata includes source URL, title when available, crawl status, HTTP status when available, duration, attempts, cleanup status, cleanup model, removed-artifact summary, warnings, and counts.

<example image: crawl_url tool call showing validated URL input, cleanedText preview, crawl metadata, cleanup metadata, and CRAWL_URL_COMPLETE progress>

![crawl_url_flow](resources/crawl_url_flow.png)

## Run With Docker

Prerequisites:

- Docker with Docker Compose v2
- Node.js 24 and npm for host-side tests and smoke scripts

Start the stack:

```bash
cp .env.example .env
docker compose up --build
```

The main service is `mcp-server`. The default development binding publishes the MCP server on `127.0.0.1`; SearXNG and crawl4ai run inside the Compose network.

Check health:

```bash
curl -fsS http://127.0.0.1:3000/healthz
```

Expected shape:

```json
{
  "service": "websearch-mcp",
  "status": "healthy",
  "contractVersion": "v1",
  "tools": ["search", "semantic_search", "crawl_url", "contract"]
}
```

## MCP Endpoint

The Streamable HTTP MCP endpoint is:

```text
http://127.0.0.1:3000/mcp
```

For another container in the same Compose project:

```text
http://mcp-server:3000/mcp
```

Generic MCP client config:

```json
{
  "transport": "streamable-http",
  "url": "http://127.0.0.1:3000/mcp"
}
```

`/healthz` is only an HTTP health endpoint. It is not an MCP endpoint.

## Contract Discovery

MCP clients can inspect stable integration docs through resources and prompts:

- `websearch://progress`
- `websearch://tool-choice`
- `websearch://prompts/semantic-query`
- `websearch://prompts/rerank`
- `websearch://prompts/cleanup`
- `websearch://prompts/url-cleanup`

Registered prompt contracts:

- `semantic-query`
- `rerank`
- `cleanup`
- `url-cleanup`

Some clients expose only `tools/list` and `tools/call`. In that case, call `contract`. It returns the same v1 contract surface in `structuredContent`, including available methods, tool names, resource URIs, prompt names, progress stages, typed error fields, and the safety boundary.

Resource payloads are JSON objects with `schemaVersion: "v1"`. Human-readable documentation is embedded as Markdown string fields.

## Errors, Statuses, And Logs

Successful search responses use:

- `complete`: requested count was returned.
- `partial`: at least one clean result was returned, but fewer than requested.
- `empty`: no clean result survived the bounded pipeline.

Tool errors include JSON text and `structuredContent` with:

```json
{
  "schemaVersion": "v1",
  "status": "error",
  "errorCode": "SEARCH_BACKEND_ERROR",
  "stage": "search",
  "retryable": true,
  "safeMessage": "Search backend failed; retry later."
}
```

Search execution failures emit a final `SEARCH_FAILED` progress event. Direct URL failures emit a final `CRAWL_URL_FAILED` progress event.

Retryable search cleanup model-call failures can complete as `partial` or `empty` with `cleanup_failed` metadata. Cleanup configuration and schema/invariant failures remain typed errors. `crawl_url` cleanup model failures are typed errors and do not return raw uncleaned page text as success.

Structured lifecycle logs are JSON objects with request ID, stage, status, duration, query hash or URL hash, counts, and retryable error metadata. Logs do not include raw query text, raw URL strings, crawled markdown, cleaned text, cleaned excerpts, API keys, or raw upstream provider messages.

## Smoke Tests

Install dependencies:

```bash
npm ci
```

Run the normal MCP smoke test against a running stack:

```bash
MCP_URL=http://127.0.0.1:3000/mcp npm run smoke:mcp
```

The smoke client connects to `/mcp`, lists tools, calls `contract`, calls `search`, checks `schemaVersion: "v1"` and `status`, verifies progress events, reads all `websearch://` resources, and retrieves the registered prompt contracts. It also verifies that `semantic_search`, `crawl_url`, `QUERY_GENERATED`, and tool-choice guidance are discoverable without requiring a live semantic model call.

Run the deterministic typed-error path:

```bash
npm run smoke:mcp:typed-error
```

That command starts a temporary MCP server on `127.0.0.1:31337` with an intentionally unreachable SearXNG URL, calls `search`, and verifies typed error data plus `SEARCH_FAILED` progress. Override the temporary port with `WEBSEARCH_SMOKE_MANAGED_PORT`.

To test a manually misconfigured running server:

```bash
MCP_URL=http://127.0.0.1:3000/mcp WEBSEARCH_SMOKE_EXPECT_TYPED_ERROR=true WEBSEARCH_SMOKE_MANAGED_TYPED_ERROR=false npm run smoke:mcp
```

If smoke output says `schemaVersion` or `status` is missing, the client is probably connected to a stale Docker image. Stop the stack and rebuild with:

```bash
docker compose up --build
```

## Environment

Copy `.env.example` to `.env` before running Compose.

Core variables:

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
- `OPENAI_API_KEY`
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

`WEBSEARCH_CRAWL_MAX_PAGES` caps how many pages the search pipeline can scrape for one search call, including fallback candidates. `WEBSEARCH_DEBUG_METADATA=false` keeps full cleaned page text out of normal search responses.

`.env.example` also reserves future `WEBSEARCH_OPENAI_CONCURRENCY`, `WEBSEARCH_REQUEST_TIMEOUT_MS`, and `WEBSEARCH_PIPELINE_CONCURRENCY` knobs. They are documented for continuity but are not part of the current active runtime contract.

## Verification

Local verification commands:

```bash
npm test
npm run typecheck
npm run build
docker compose config >/tmp/websearch-compose.yml
```

## Current Scope

Included:

- Streamable HTTP MCP endpoint.
- Docker Compose runtime.
- SearXNG search.
- crawl4ai scraping.
- OpenAI semantic query generation, reranking, and cleanup.
- Tool-visible contract fallback.
- MCP resources and prompt contracts.
- Typed errors, progress tokens, and redaction-safe lifecycle logs.

Intentionally not included:

- stdio transport, stdio wrapper, or stdio bridge.
- legacy SSE endpoint.
- browser UI.
- database.
- authentication layer.
- proxy, VPN, Tor, or access-control bypass behavior.

## Stop

```bash
docker compose down
```
