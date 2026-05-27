# Websearch MCP

Local-first Streamable HTTP MCP service for web search workflows. Phase 1 provides a deterministic `search` tool and Dockerized runtime so local MCP clients can verify connection, health, input validation, and progress delivery before real search and crawl integrations are added.

The service is not a proxy or evasion system. It is a local MCP server intended to return relevant web evidence through bounded, transparent request pipelines as later phases add SearXNG, crawl4ai, and model-based cleanup.

## Prerequisites

- Docker with Docker Compose v2
- Node.js 24 and npm for the host-side smoke client

## Run With Docker

```bash
cp .env.example .env
docker compose up --build
```

The Compose service is named `mcp-server`. Host access is published to `127.0.0.1` by default, while other containers on the same Compose network can reach the service by its service name.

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

## Phase 1 Tool Contract

Phase 1 exposes one deterministic MCP tool:

- `search`
  - `query`: non-empty string
  - `n`: optional integer result count
  - default result count: `5`
  - maximum result count: `20` by default through `WEBSEARCH_MAX_RESULTS`

When the MCP client requests progress for a tool call, the server emits `SEARCH_START` before deterministic search processing begins.

## Environment

Copy `.env.example` to `.env` before running Compose. Phase 1 uses the local runtime and result-limit variables:

- `WEBSEARCH_BIND_HOST`
- `WEBSEARCH_MCP_HOST`
- `WEBSEARCH_MCP_PORT`
- `WEBSEARCH_DEFAULT_RESULTS`
- `WEBSEARCH_MAX_RESULTS`
- `WEBSEARCH_ALLOWED_HOSTS`
- `WEBSEARCH_ALLOWED_ORIGINS`

`.env.example` also documents future SearXNG, crawl4ai, OpenAI model, timeout, and concurrency settings. Those future values are not required for Phase 1 startup or smoke verification.

## Phase 1 Scope

Phase 1 intentionally has no stdio transport, stdio wrapper, or stdio bridge.

Phase 1 also intentionally has no legacy SSE endpoint, real SearXNG calls, crawl4ai calls, OpenAI calls, database, browser UI, or authentication layer. Those concerns are reserved for later phases once the Streamable HTTP runtime foundation is proven.

## Stop

```bash
docker compose down
```
