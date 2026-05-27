# Phase 1: mcp-runtime-foundation - Research

**Researched:** 2026-05-27
**Domain:** MCP Streamable HTTP runtime, Node.js/TypeScript service foundation, Docker local development
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
## Implementation Decisions

### MCP Connection Shape

- **D-01:** Phase 1 should make Streamable HTTP the primary MCP transport. This matches the containerized service model and makes the server reusable by local projects and local containers.
- **D-02:** Do not make Codex-specific assumptions in the server contract, docs, or naming. Codex setup examples may be useful later, but the product is a generic MCP websearch service.
- **D-03:** The Dockerized service should bind the MCP HTTP endpoint to `127.0.0.1` for host tools while also being reachable by Docker Compose service name for other local containers.
- **D-04:** Phase 1 should be HTTP-only. Do not implement a stdio transport, stdio wrapper, or stdio bridge documentation in this phase.
- **D-05:** Phase 1 connectability should be proven with both a health endpoint and a scripted MCP initialize/tools-list smoke test against the Streamable HTTP endpoint.

### the agent's Discretion
The agent may choose the server implementation language, MCP framework, validation library, test runner, health endpoint path, default local port, and Docker image structure during planning, as long as the choices support the locked decisions above and preserve the project constraints in `.planning/PROJECT.md`.

### Deferred Ideas (OUT OF SCOPE)
- stdio transport, wrapper, or bridge documentation — deferred unless a later phase needs compatibility with stdio-only MCP clients.
- Real search, crawling, ranking, privacy rotation, and final result shaping — already assigned to later roadmap phases.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MCP-01 | MCP client can call a search tool with a query and optional result count. | Use MCP `tools/list` and `tools/call`; the official tool schema supports `inputSchema` and structured tool results. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/server/tools] |
| RUN-01 | Developer can start the MCP server and required local services with Docker Compose. | Use Docker Compose with one `mcp-server` service in Phase 1; real SearXNG/crawl4ai containers remain deferred because the phase has a deterministic stub. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md] |
| RUN-02 | Developer can configure SearXNG URL, crawl settings, OpenAI model IDs, API keys, result limits, timeouts, and concurrency through environment variables. | Define and document env vars now, but only enforce the result-count env vars in the stub path. [CITED: .planning/REQUIREMENTS.md] |
| RUN-03 | Developer can run the server locally without a hosted SaaS dependency beyond configured upstream APIs. | Phase 1 has no real upstream calls; the Dockerized stub should run without OpenAI, SearXNG, or crawl4ai being available. [CITED: .planning/ROADMAP.md] |
| RUN-04 | Developer can connect Codex or another local MCP client to the running server using documented configuration. | Provide a generic Streamable HTTP MCP endpoint plus a scripted SDK smoke client; keep product docs client-agnostic. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md] |
| PROG-01 | Server emits a `SEARCH_START` progress token before querying SearXNG. | Use MCP `notifications/progress` when the request includes `_meta.progressToken`; emit `message: "SEARCH_START"` and `_meta.stage: "SEARCH_START"` before stub processing. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress] [CITED: https://modelcontextprotocol.io/specification/2025-11-25/schema] |
</phase_requirements>

## Summary

Use Node.js 24 LTS, TypeScript, Express, Zod, and the stable `@modelcontextprotocol/sdk` v1 package for Phase 1. [CITED: https://nodejs.org/en/about/previous-releases] [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md] [VERIFIED: npm registry] The official SDK repository states that SDK v2 split packages are still pre-alpha and that v1.x remains recommended for production use until v2 stabilizes, so the planner should not start Phase 1 on `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, or middleware split packages yet. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md] [VERIFIED: npm registry]

Streamable HTTP should be implemented as the only MCP transport at `/mcp`, with a separate non-MCP HTTP health endpoint at `/healthz`. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md] The MCP endpoint must handle POST requests with `Accept: application/json, text/event-stream`, should support SSE responses when progress is emitted, and should bind locally for host use while Docker Compose networking keeps it reachable by service name from other containers. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]

The stub search contract should be deterministic: validate `query` as a non-empty string, validate `n` as an integer defaulting to `WEBSEARCH_DEFAULT_RESULTS=5`, reject values above `WEBSEARCH_MAX_RESULTS=20` in Phase 1, emit `SEARCH_START` if the client requested progress, and return fixed structured content that echoes normalized inputs without touching SearXNG or crawl4ai. [CITED: .planning/REQUIREMENTS.md] [CITED: https://modelcontextprotocol.io/specification/2025-11-25/server/tools]

**Primary recommendation:** Plan a minimal TypeScript MCP server using stable `@modelcontextprotocol/sdk@1.29.0`, Express, Zod, Docker Compose, `/mcp`, `/healthz`, a deterministic `search` stub, and an SDK-based smoke client that verifies initialize, tools/list, tools/call, and `SEARCH_START` progress.

## Project Constraints (from AGENTS.md)

- The project is a local-first MCP server for web search and website scraping, not a proxy. [CITED: AGENTS.md]
- Docker launch is required for local development and reuse by other local projects. [CITED: AGENTS.md]
- SearXNG is the required search backend and crawl4ai is the required scraping backend in later phases. [CITED: AGENTS.md]
- SearXNG requests must use `safesearch=2` by default when real search is implemented. [CITED: AGENTS.md]
- Default `n` is 5 and configurable maximum is 20 for now. [CITED: AGENTS.md]
- Reranking and noise reduction use configurable OpenAI GPT-5.4 mini-class model IDs in later phases. [CITED: AGENTS.md]
- The MCP server must emit structured progress tokens for clients that stream progress to a UI layer. [CITED: AGENTS.md]
- v1 supports local privacy rotation only and must not present itself as evasion or proxy infrastructure. [CITED: AGENTS.md]
- The pipeline must limit concurrency, cap expensive work, stream progress promptly, and avoid scraping more pages than needed. [CITED: AGENTS.md]
- Before file-changing work, use a GSD workflow entry point unless the user explicitly bypasses it. [CITED: AGENTS.md]
- No project-specific skill files exist under `.codex/skills` or `.agents/skills`. [VERIFIED: filesystem]

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| MCP Streamable HTTP endpoint | API / Backend | Docker / Local Runtime | The MCP server owns initialization, capabilities, tools, progress, and request handling; Docker only exposes the service locally. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] |
| Health check | API / Backend | Docker / Local Runtime | `/healthz` should be a simple HTTP endpoint for Compose and developer checks, separate from MCP protocol messages. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md] |
| Stub search tool | API / Backend | — | Tool validation and deterministic response generation belong in the MCP server, not the client. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/server/tools] |
| Progress emission | API / Backend | MCP Client | The server sends `notifications/progress`; the client must supply `_meta.progressToken` and consume notifications. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress] |
| Docker startup and host/container reachability | Docker / Local Runtime | API / Backend | Compose publishes the host port and gives other services DNS access by service name; the server must listen on the configured container host/port. [CITED: https://docs.docker.com/reference/compose-file/services/] |
| Local developer documentation | Repository Docs | Docker / Local Runtime | Clean-checkout setup depends on documented env vars, compose commands, and smoke-test commands. [CITED: .planning/ROADMAP.md] |

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Node.js | 24 LTS | Runtime and Docker base image target | Node.js 24 is the active LTS line as of the research date; production apps should use Active or Maintenance LTS rather than Current. [CITED: https://nodejs.org/en/about/previous-releases] |
| `@modelcontextprotocol/sdk` | 1.29.0 | MCP server/client SDK, `McpServer`, Streamable HTTP transport, smoke client | Official SDK v1 remains recommended while v2 is pre-alpha; package exists on npm, slopcheck returned OK, and no postinstall script was present. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md] [VERIFIED: npm registry] |
| `express` | 5.2.1 | HTTP server wrapper for `/mcp` and `/healthz` | The MCP SDK v1 docs and examples use Express around Streamable HTTP, and package audit passed. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] [VERIFIED: npm registry] |
| `zod` | 4.4.3 | Tool input validation for `query` and `n` | Official SDK docs use Zod for MCP tool `inputSchema`, and package audit passed. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] [VERIFIED: npm registry] |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `typescript` | 6.0.3 | Compile and type-check the service | Use for strict project compilation; package name verified via official TypeScript install docs and npm. [CITED: https://www.typescriptlang.org/download/] [VERIFIED: npm registry] |
| `tsx` | 4.22.3 | Run TypeScript dev scripts and smoke client without a build step | Use for local `dev` and `smoke:mcp` scripts; package audit passed and source repo is public. [CITED: https://github.com/privatenumber/tsx] [VERIFIED: npm registry] |
| `@types/node` | 25.9.1 | Node.js ambient types | Use as a dev dependency for TypeScript compilation against the installed Node runtime. [CITED: https://github.com/Definitelytyped/DefinitelyTyped] [VERIFIED: npm registry] |
| `@types/express` | 5.0.6 | Express TypeScript declarations | Use only if Express 5 project compilation requires external declarations. [CITED: https://www.npmjs.com/package/%40types/express] [VERIFIED: npm registry] |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@modelcontextprotocol/sdk` v1 | `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, `@modelcontextprotocol/node`, `@modelcontextprotocol/express` v2 alpha packages | V2 split packages match current main-branch docs, but the official README labels them pre-alpha and recommends v1.x for production use. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md] |
| Express | Node built-in `http` | Node `http` reduces dependencies, but the SDK docs show Express helpers and middleware for localhost DNS rebinding protection. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] |
| `vitest` | Node built-in `node:test` | `vitest` was flagged SUS by slopcheck because its name is close to `vite`; use `node:test` for Phase 1 smoke/unit tests unless a human explicitly approves Vitest. [VERIFIED: slopcheck] |
| Stateful Streamable HTTP session | Stateless Streamable HTTP transport | Stateless is simpler, but progress over SSE and local client compatibility are easier to verify with the official Streamable HTTP example shape; planner should use the simplest SDK-supported mode that still passes progress smoke tests. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] |

**Installation:**
```bash
npm install @modelcontextprotocol/sdk express zod
npm install --save-dev typescript tsx @types/node @types/express
```

**Version verification performed:**
```bash
npm view @modelcontextprotocol/sdk version time.modified repository.url scripts.postinstall --json
npm view express version time.modified repository.url scripts.postinstall --json
npm view zod version time.modified repository.url scripts.postinstall --json
npm view typescript version time.modified repository.url scripts.postinstall --json
npm view tsx version time.modified repository.url scripts.postinstall --json
npm view @types/node version time.modified repository.url scripts.postinstall --json
npm view @types/express version time.modified repository.url scripts.postinstall --json
```

## Package Legitimacy Audit

> Slopcheck 0.6.1 did not support `--json`; the npm ecosystem check was run as `slopcheck install --ecosystem npm ...`. [VERIFIED: slopcheck] Registry versions, publish metadata, source repos, weekly downloads, and postinstall scripts were checked with `npm view` and npm downloads API. [VERIFIED: npm registry]

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `@modelcontextprotocol/sdk` | npm | created 2024-11-11; modified 2026-03-30 | 36,068,422/wk | github.com/modelcontextprotocol/typescript-sdk | OK | Approved |
| `express` | npm | created 2010-12-29; modified 2026-05-19 | 103,326,839/wk | github.com/expressjs/express | OK | Approved |
| `zod` | npm | created 2020-03-07; modified 2026-05-04 | 178,712,144/wk | github.com/colinhacks/zod | OK | Approved |
| `typescript` | npm | created 2012-10-01; modified 2026-04-16 | 201,164,867/wk | github.com/microsoft/TypeScript | OK | Approved |
| `tsx` | npm | created 2015-08-20; modified 2026-05-19 | 61,081,390/wk | github.com/privatenumber/tsx | OK | Approved |
| `@types/node` | npm | created 2016-05-17; modified 2026-05-19 | 336,810,329/wk | github.com/DefinitelyTyped/DefinitelyTyped | OK | Approved |
| `@types/express` | npm | created 2016-05-17; modified 2025-12-01 | 55,658,019/wk | github.com/DefinitelyTyped/DefinitelyTyped | OK | Approved if needed |
| `vitest` | npm | created 2021-12-03; modified 2026-05-20 | 59,785,624/wk | github.com/vitest-dev/vitest | SUS | Not recommended for Phase 1; use `node:test` unless human approves |

**Packages removed due to slopcheck [SLOP] verdict:** none. [VERIFIED: slopcheck]
**Packages flagged as suspicious [SUS]:** `vitest`; planner should not install it in Phase 1 without a human verification checkpoint. [VERIFIED: slopcheck]
**Postinstall scripts:** none returned for recommended packages. [VERIFIED: npm registry]

## Architecture Patterns

### System Architecture Diagram

```text
Local MCP client / smoke script
        |
        | HTTP POST /mcp
        | initialize -> notifications/initialized -> tools/list -> tools/call(search)
        v
Docker-published localhost port 127.0.0.1:${WEBSEARCH_MCP_PORT:-3000}
        |
        v
Express app
  |-- GET /healthz --------------------------> JSON health response
  |
  `-- ALL /mcp ------------------------------> MCP Streamable HTTP transport
                                                |
                                                v
                                             McpServer
                                                |
                                                v
                                      search tool input schema
                                      query: non-empty string
                                      n: integer default 5 max 20
                                                |
                                                | if ctx has progressToken:
                                                | notifications/progress SEARCH_START
                                                v
                                      deterministic stub result
                                                |
                                                v
                                      MCP tool result with text content
                                      and structuredContent
```

### Recommended Project Structure

```text
src/
├── config.ts              # env parsing, defaults, validation
├── http.ts                # Express app, /healthz, /mcp wiring
├── mcp/
│   ├── server.ts          # McpServer factory and transport connection
│   ├── progress.ts        # progress enum and notify helper
│   └── tools/
│       └── search.ts      # deterministic stub search tool
└── index.ts               # process entry point

scripts/
└── smoke-mcp.ts           # Streamable HTTP initialize/tools-list/tools-call smoke client

test/
└── search-tool.test.ts    # node:test validation and deterministic stub tests
```

### Pattern 1: Streamable HTTP Endpoint

**What:** Mount a single MCP endpoint path such as `/mcp` that accepts Streamable HTTP POST and GET/ALL handling through the SDK transport. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports]
**When to use:** Use for the only Phase 1 MCP transport; do not add stdio, legacy SSE, or compatibility bridges. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]

**Example:**
```typescript
// Source: MCP SDK v1 server docs and package exports.
// https://ts.sdk.modelcontextprotocol.io/documents/server.html
import express from 'express';
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

const app = express();
app.use(express.json());

app.get('/healthz', (_req, res) => {
  res.json({ ok: true, service: 'websearch-mcp' });
});

app.all('/mcp', async (req, res) => {
  const server = new McpServer({ name: 'websearch-mcp', version: '0.1.0' });
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID()
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
```

### Pattern 2: Tool Schema and Structured Result

**What:** Register `search` with a Zod input schema, return both text content and machine-readable `structuredContent`. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] [CITED: https://modelcontextprotocol.io/specification/2025-11-25/server/tools]
**When to use:** Use for MCP-01 and deterministic Phase 1 verification. [CITED: .planning/ROADMAP.md]

**Example:**
```typescript
// Source: MCP SDK v1 tool registration docs.
// https://ts.sdk.modelcontextprotocol.io/documents/server.html
import { z } from 'zod';

const searchInput = z.object({
  query: z.string().trim().min(1),
  n: z.number().int().min(1).max(maxResults).default(defaultResults)
});

server.registerTool(
  'search',
  {
    title: 'Search',
    description: 'Return deterministic stub search results for local MCP runtime verification.',
    inputSchema: searchInput
  },
  async ({ query, n }, ctx) => {
    await notifySearchStart(ctx);
    const output = { query, n, results: buildStubResults(query, n) };
    return {
      content: [{ type: 'text', text: JSON.stringify(output) }],
      structuredContent: output
    };
  }
);
```

### Pattern 3: Progress Token Emission

**What:** Only send `notifications/progress` when the client request includes `_meta.progressToken`; include monotonically increasing `progress`, optional `total`, `message: "SEARCH_START"`, and `_meta.stage: "SEARCH_START"`. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress] [CITED: https://modelcontextprotocol.io/specification/2025-11-25/schema]
**When to use:** Use before any stub processing in Phase 1 and before SearXNG calls in Phase 2. [CITED: .planning/REQUIREMENTS.md]

**Example:**
```typescript
// Source: MCP SDK progress docs.
// https://ts.sdk.modelcontextprotocol.io/documents/server.html
async function notifySearchStart(ctx: { mcpReq?: any }) {
  const progressToken = ctx.mcpReq?._meta?.progressToken;
  if (progressToken === undefined) return;

  await ctx.mcpReq.notify({
    method: 'notifications/progress',
    params: {
      progressToken,
      progress: 1,
      total: 1,
      message: 'SEARCH_START',
      _meta: { stage: 'SEARCH_START' }
    }
  });
}
```

### Pattern 4: SDK Smoke Client

**What:** Use the official TypeScript SDK client transport to connect to `http://127.0.0.1:${PORT}/mcp`, list tools, call `search`, and capture progress through `onprogress`. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md]
**When to use:** Use as the required scripted smoke test from D-05. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]

**Example:**
```typescript
// Source: MCP SDK client docs.
// https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const client = new Client({ name: 'websearch-mcp-smoke', version: '0.1.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(process.env.MCP_URL!)));

const { tools } = await client.listTools();
const progress: unknown[] = [];
const result = await client.callTool(
  { name: 'search', arguments: { query: 'mcp test', n: 2 } },
  { onprogress: event => progress.push(event) }
);

if (!tools.some(tool => tool.name === 'search')) throw new Error('search tool missing');
if (!progress.some(event => JSON.stringify(event).includes('SEARCH_START'))) {
  throw new Error('SEARCH_START progress missing');
}
console.log(JSON.stringify(result.structuredContent ?? result.content));
await client.close();
```

### Anti-Patterns to Avoid

- **Implementing stdio in Phase 1:** This violates D-04 and expands the test matrix before the HTTP runtime is proven. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]
- **Starting on MCP SDK v2 split packages:** Official README says v2 is pre-alpha; using it now risks churn in core runtime scaffolding. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md]
- **Skipping Origin/Host validation because the server is local:** The MCP transport spec calls out DNS rebinding risk for localhost servers. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports]
- **Sending progress without a client progress token:** MCP progress notifications must reference an active request token. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress]
- **Returning only prose from the stub:** MCP tool results may carry `structuredContent`; the smoke test should assert machine-readable fields. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/server/tools]

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| MCP JSON-RPC lifecycle and Streamable HTTP session behavior | Custom JSON-RPC router and manual initialize/tools/list logic | `@modelcontextprotocol/sdk` | The SDK already implements MCP server/client primitives and Streamable HTTP transports. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] |
| Tool argument validation | Ad hoc `typeof` checks scattered in handlers | Zod schema passed as `inputSchema` | The SDK docs show schema-driven tool registration, and this keeps `query`/`n` validation centralized. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] |
| MCP progress transport | Custom SSE endpoint outside MCP | `notifications/progress` through SDK request context | The MCP spec defines progress notifications tied to a request progress token. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress] |
| Client smoke protocol | Handwritten raw `curl` JSON-RPC sequence as the only proof | SDK smoke client plus optional curl health check | The SDK client handles initialize/session details and exposes `listTools`, `callTool`, and progress callbacks. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md] |
| Local HTTP security checks | Trusting localhost implicitly | SDK Express helper or explicit Host/Origin allowlist middleware | The MCP spec requires Origin validation and recommends localhost binding for local servers. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] |

**Key insight:** MCP transport semantics, progress-token association, and initialization sequencing are protocol work; custom implementations add risk without helping the Phase 1 goal. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle]

## Common Pitfalls

### Pitfall 1: Protocol Version Drift
**What goes wrong:** Planning against the 2025-06-18 link from discussion misses current 2025-11-25 details such as header casing examples and SSE reconnect behavior. [CITED: https://modelcontextprotocol.io/specification]
**Why it happens:** The discussion context intentionally locked Streamable HTTP but linked an older protocol page. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]
**How to avoid:** Use the current 2025-11-25 spec while preserving the locked HTTP-only transport decision. [CITED: https://modelcontextprotocol.io/specification]
**Warning signs:** Tests hard-code old protocol-version headers or assume no Streamable HTTP GET/SSE behavior. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports]

### Pitfall 2: No Progress Because Client Did Not Request It
**What goes wrong:** The server appears not to emit `SEARCH_START` because the smoke client did not request progress with `_meta.progressToken`. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress]
**Why it happens:** MCP progress is optional and request-scoped. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress]
**How to avoid:** Use the SDK client `onprogress` option in the smoke script and assert that the callback receives `SEARCH_START`. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md]
**Warning signs:** Only `curl` is used for `tools/call`, or progress is asserted from server logs instead of client-observed notifications. [ASSUMED]

### Pitfall 3: Binding to `0.0.0.0` on the Host
**What goes wrong:** A local MCP server becomes reachable from more network interfaces than intended. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports]
**Why it happens:** Docker examples often publish services broadly by default if host binding is not explicit. [ASSUMED]
**How to avoid:** Publish Compose ports as `127.0.0.1:${WEBSEARCH_MCP_PORT:-3000}:3000` for host access and rely on the Compose service name for container-to-container access. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md] [CITED: https://docs.docker.com/reference/compose-file/services/]
**Warning signs:** Compose uses `"3000:3000"` rather than `"127.0.0.1:3000:3000"`. [ASSUMED]

### Pitfall 4: Pulling Real Search Into Phase 1
**What goes wrong:** The foundation phase grows into SearXNG/crawl4ai integration and loses deterministic verification. [CITED: .planning/ROADMAP.md]
**Why it happens:** Runtime env vars for later phases look tempting to wire immediately. [ASSUMED]
**How to avoid:** Document all future env vars, but only use `WEBSEARCH_DEFAULT_RESULTS`, `WEBSEARCH_MAX_RESULTS`, host, port, and log level in Phase 1. [CITED: .planning/REQUIREMENTS.md]
**Warning signs:** Phase 1 smoke tests depend on network search results or upstream API keys. [CITED: .planning/ROADMAP.md]

## Code Examples

Verified patterns from official sources:

### MCP Initialization Sequence

```json
// Source: https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-11-25",
    "capabilities": {},
    "clientInfo": { "name": "websearch-mcp-smoke", "version": "0.1.0" }
  }
}
```

### MCP Tools Call Shape

```json
// Source: https://modelcontextprotocol.io/specification/2025-11-25/server/tools
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "search",
    "arguments": { "query": "mcp test", "n": 2 },
    "_meta": { "progressToken": "smoke-1" }
  }
}
```

### Compose Port Binding Shape

```yaml
# Source: https://docs.docker.com/reference/compose-file/services/
services:
  mcp-server:
    build: .
    ports:
      - "${WEBSEARCH_BIND_HOST:-127.0.0.1}:${WEBSEARCH_MCP_PORT:-3000}:3000"
    environment:
      WEBSEARCH_MCP_HOST: "0.0.0.0"
      WEBSEARCH_MCP_PORT: "3000"
      WEBSEARCH_DEFAULT_RESULTS: "${WEBSEARCH_DEFAULT_RESULTS:-5}"
      WEBSEARCH_MAX_RESULTS: "${WEBSEARCH_MAX_RESULTS:-20}"
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| HTTP+SSE transport | Streamable HTTP | MCP 2024-11-05 transport was replaced by Streamable HTTP in later specs. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] | Phase 1 should expose one `/mcp` Streamable HTTP endpoint and no legacy SSE endpoints. |
| MCP spec 2025-06-18 | MCP spec 2025-11-25 | Current protocol version is 2025-11-25 as of research. [CITED: https://modelcontextprotocol.io/specification] | Smoke scripts should negotiate or use the current protocol version unless the SDK handles negotiation internally. |
| MCP SDK v2 split packages | MCP SDK v1 stable package | Main branch README says v2 is pre-alpha and v1.x remains recommended for production until v2 stabilizes. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md] | Use `@modelcontextprotocol/sdk@1.29.0` for Phase 1 to reduce churn. |
| Full external integration in first milestone | Deterministic stub before SearXNG/crawl4ai | Roadmap assigns real search and crawl to later phases. [CITED: .planning/ROADMAP.md] | Keep Phase 1 fast, repeatable, and independent of upstream services. |

**Deprecated/outdated:**
- Legacy HTTP+SSE should not be implemented in Phase 1 because Streamable HTTP is the selected transport and the spec marks HTTP+SSE as replaced/deprecated. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]
- SDK v2 split packages should not be used for Phase 1 because official README labels them pre-alpha. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md]

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Docker examples can accidentally publish broadly if host binding is not explicit. | Common Pitfalls | Low; planner can still explicitly bind `127.0.0.1` from locked D-03. |
| A2 | Curl-only `tools/call` checks are insufficient for progress because SDK clients make progress callbacks easier to assert. | Common Pitfalls | Medium; a raw JSON-RPC test can work, but would take more protocol plumbing. |
| A3 | Phase 1 should document future env vars but only enforce result-count/runtime env vars in code. | Common Pitfalls | Medium; planner may choose to validate all env vars early, but must avoid requiring unused services or API keys. |

## Open Questions (RESOLVED)

1. **Exact local MCP client configuration format**
   - What we know: The product contract must be generic and Streamable HTTP. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]
   - What's unclear: Codex client configuration for Streamable HTTP may change independently of this project. [ASSUMED]
   - Resolution: Document a generic MCP Streamable HTTP URL plus the SDK smoke script as the authoritative Phase 1 verification. Codex-specific config is deferred unless verified during implementation, preserving D-02. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md] [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]

2. **Reject versus clamp `n > max`**
   - What we know: Requirements allow rejecting or clamping above the configured maximum in v1 search behavior, and Phase 1 success says input validation is required. [CITED: .planning/REQUIREMENTS.md] [CITED: .planning/ROADMAP.md]
   - What's unclear: The user has not locked reject versus clamp for Phase 1. [CITED: .planning/phases/01-mcp-runtime-foundation/01-CONTEXT.md]
   - Resolution: Reject `n > WEBSEARCH_MAX_RESULTS` with a tool-level validation error in Phase 1 because it proves validation deterministically and avoids hidden input mutation. [ASSUMED]

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Node.js | TypeScript runtime and smoke scripts | yes | v26.0.0 installed locally; target Docker runtime should be Node 24 LTS | Use Docker `node:24` image for reproducible local stack. [CITED: https://nodejs.org/en/about/previous-releases] |
| npm | Package install and scripts | yes | 11.12.1 | Use npm in Phase 1; do not introduce pnpm/yarn unless user requests it. [ASSUMED] |
| Docker | RUN-01 local stack | yes | Docker 29.5.2 | Blocking if absent on another machine; docs should say Docker is required. [VERIFIED: local command] |
| Docker Compose | RUN-01 local stack | yes | v2.21.0-desktop.1 | Blocking if absent on another machine; docs should use `docker compose`. [VERIFIED: local command] |
| curl | Health endpoint smoke check | yes | 8.7.1 | SDK smoke client covers MCP if curl is absent. [VERIFIED: local command] |
| ctx7 | Context7 documentation lookup | no | — | Official MCP docs and GitHub docs were used. [VERIFIED: local command] |

**Missing dependencies with no fallback:** none for research. [VERIFIED: local command]

**Missing dependencies with fallback:**
- `ctx7` is missing; official MCP docs, official SDK docs, and npm registry checks were used instead. [VERIFIED: local command]

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | no for Phase 1 | Do not add auth in Phase 1; localhost binding and Origin/Host checks are the relevant controls. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] |
| V3 Session Management | yes | Use SDK Streamable HTTP session handling if stateful sessions are enabled; do not hand-roll session IDs. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] |
| V4 Access Control | limited | Bind host exposure to `127.0.0.1` and validate Host/Origin for localhost server safety. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] |
| V5 Input Validation | yes | Use Zod for `query` and `n`; reject invalid inputs before stub processing. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] |
| V6 Cryptography | limited | If stateful sessions generate IDs, use cryptographically secure UUID generation from Node `crypto.randomUUID`. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] |

OWASP ASVS categories V2 through V6 are recognized application security categories in the OWASP Developer Guide. [CITED: https://devguide.owasp.org/en/03-requirements/05-asvs/]

### Known Threat Patterns for Node/Express MCP Local Server

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| DNS rebinding against localhost MCP server | Spoofing / Elevation of Privilege | Validate `Origin` on incoming connections and bind host exposure to localhost. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] |
| Tool parameter abuse through malformed `query` or `n` | Tampering | Schema-validate inputs with Zod and enforce max results from env. [CITED: https://ts.sdk.modelcontextprotocol.io/documents/server.html] |
| Progress flooding | Denial of Service | Emit exactly one Phase 1 progress notification and stop after completion. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress] |
| Accidental upstream secret requirement | Information Disclosure / Reliability | Phase 1 should not require OpenAI API keys, SearXNG, or crawl4ai to run the stub. [CITED: .planning/ROADMAP.md] |

## Sources

### Primary (HIGH confidence)
- https://modelcontextprotocol.io/specification - Current MCP protocol version and versioning.
- https://modelcontextprotocol.io/specification/2025-11-25/basic/transports - Streamable HTTP transport, headers, session management, DNS rebinding warning.
- https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle - MCP initialize and initialized lifecycle.
- https://modelcontextprotocol.io/specification/2025-11-25/server/tools - `tools/list`, `tools/call`, tool schema, structured content.
- https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress - progress tokens and `notifications/progress`.
- https://modelcontextprotocol.io/specification/2025-11-25/schema - progress notification params and `_meta`.
- https://ts.sdk.modelcontextprotocol.io/documents/server.html - SDK v1 server APIs, Streamable HTTP, Zod tool schemas, progress notify.
- https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md - SDK client Streamable HTTP, `listTools`, `callTool`, `onprogress`.
- https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md - SDK v2 pre-alpha status and v1 recommendation.
- npm registry commands for package versions, sources, postinstall scripts, and weekly downloads.
- `slopcheck install --ecosystem npm ...` package legitimacy gate.

### Secondary (MEDIUM confidence)
- https://docs.docker.com/reference/compose-file/services/ - Compose services, ports, environment, and healthcheck reference.
- https://nodejs.org/en/about/previous-releases - Node release status and LTS recommendation.
- https://www.typescriptlang.org/download/ - TypeScript package installation.
- https://github.com/privatenumber/tsx - tsx source repository and purpose.
- https://github.com/Definitelytyped/DefinitelyTyped - Type declaration repository.
- https://devguide.owasp.org/en/03-requirements/05-asvs/ - ASVS category references.

### Tertiary (LOW confidence)
- None used for recommendations.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - MCP SDK v1 recommendation is from official SDK README, official v1 docs, npm registry, and slopcheck. [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/README.md] [VERIFIED: npm registry] [VERIFIED: slopcheck]
- Architecture: HIGH - Streamable HTTP, lifecycle, tools, and progress behavior are from current MCP specification and official SDK docs. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports]
- Pitfalls: MEDIUM - Protocol/security pitfalls are verified; some Docker ergonomics and test ergonomics are implementation-experience assumptions. [CITED: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports] [ASSUMED]

**Research date:** 2026-05-27
**Valid until:** 2026-06-26 for MCP SDK/package versions; recheck sooner if SDK v2 reaches stable release.
