# Websearch MCP

Local-first Streamable HTTP MCP service for web search workflows. Phase 2 provides a Dockerized runtime, SearXNG-backed strict-safe search, OpenAI structured reranking, selected crawl candidates for the next phase, and hourly local privacy rotation.

The service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or explicit site restrictions. It is a local MCP server intended to return relevant web evidence through bounded, transparent request pipelines as later phases add crawl4ai and model-based cleanup.

## Prerequisites

- Docker with Docker Compose v2
- Node.js 24 and npm for the host-side smoke client

## Run With Docker

```bash
cp .env.example .env
docker compose up --build
```

The main Compose service is named `mcp-server`. Host access is published to `127.0.0.1` by default, while other containers on the same Compose network can reach the service by its service name. Compose also starts the local `searxng` service used by the search pipeline.

Check the non-MCP health endpoint:

```bash
curl -fsS http://127.0.0.1:3000/healthz
```

Expected response:

```json
{"service":"websearch-mcp","status":"healthy"}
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

The smoke client connects to `/mcp`, lists tools, calls `search`, checks structured output, and verifies that `SEARCH_START` progress was observed.

## Search Tool Contract

The MCP server exposes one search tool:

- `search`
  - `query`: non-empty string
  - `n`: optional integer result count
  - default result count: `5`
  - maximum result count: `20` by default through `WEBSEARCH_MAX_RESULTS`

When the MCP client requests progress for a tool call, the server emits `SEARCH_START` before SearXNG search processing begins.

Runtime search requests always send SearXNG `format=json` and `safesearch=2`. JSON search output must stay enabled in the repo-owned `searxng/settings.yml` for the Compose stack.

OpenAI reranking is part of the active Phase 2 path. Set `OPENAI_API_KEY` and `WEBSEARCH_OPENAI_RERANK_MODEL` before using real search; missing OpenAI config or model-call failures fail clearly and do not silently return original SearXNG order.

Configured local search rate limits are enforced before outbound SearXNG calls. `WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE` controls refill capacity and `WEBSEARCH_SEARCH_RATE_LIMIT_BURST` controls the in-process burst cap.

Privacy rotation is local-only hourly rotation of the generation ID, session ID, cookie jar abstraction, cache namespace, user-agent profile, and bounded request timing. `WEBSEARCH_PRIVACY_MAX_DELAY_MS` caps the local delay at 1000 ms or less, and `WEBSEARCH_PRIVACY_USER_AGENTS` supplies the local user-agent profile list.

## Environment

Copy `.env.example` to `.env` before running Compose. Active Phase 2 variables are:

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
- `OPENAI_API_KEY`
- `WEBSEARCH_OPENAI_RERANK_MODEL`
- `WEBSEARCH_OPENAI_TIMEOUT_MS`
- `WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS`
- `WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE`
- `WEBSEARCH_SEARCH_RATE_LIMIT_BURST`
- `WEBSEARCH_PRIVACY_MAX_DELAY_MS`
- `WEBSEARCH_PRIVACY_USER_AGENTS`

`.env.example` also documents future crawl4ai, OpenAI noise-reduction, request-timeout, and pipeline-concurrency settings. Those future values are not required for the active Phase 2 search and rerank path.

## Current Scope

The service intentionally has no stdio transport, stdio wrapper, or stdio bridge.

The service also intentionally has no legacy SSE endpoint, crawl4ai page scraping, post-crawl noise reduction, final cleaned result assembly, database, browser UI, or authentication layer. Those concerns are reserved for later phases.

## Stop

```bash
docker compose down
```
