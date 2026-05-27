# Phase 1: mcp-runtime-foundation - Pattern Map

**Mapped:** 2026-05-27
**Files analyzed:** 15
**Analogs found:** 0 / 15

## File Classification

The repository currently has no application source files. `01-CONTEXT.md` states that reusable assets are absent and that the repo contains only planning artifacts plus `AGENTS.md` (lines 51-60). Therefore every implementation file below is a new-file recommendation derived from `01-RESEARCH.md`, not from an existing codebase analog.

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `package.json` | config | batch | none | no-source-analog |
| `package-lock.json` | config | batch | none | no-source-analog |
| `tsconfig.json` | config | transform | none | no-source-analog |
| `Dockerfile` | config | batch | none | no-source-analog |
| `docker-compose.yml` | config | request-response | none | no-source-analog |
| `.env.example` | config | request-response | none | no-source-analog |
| `README.md` | config | request-response | none | no-source-analog |
| `src/config.ts` | utility | transform | none | no-source-analog |
| `src/http.ts` | route | request-response | none | no-source-analog |
| `src/index.ts` | config | request-response | none | no-source-analog |
| `src/mcp/server.ts` | service | request-response | none | no-source-analog |
| `src/mcp/progress.ts` | utility | event-driven | none | no-source-analog |
| `src/mcp/tools/search.ts` | service | request-response | none | no-source-analog |
| `scripts/smoke-mcp.ts` | utility | request-response | none | no-source-analog |
| `test/search-tool.test.ts` | test | request-response | none | no-source-analog |

## Pattern Assignments

### `package.json` (config, batch)

**Analog:** none.

**Use research guidance:** Node.js 24 LTS, TypeScript, Express, Zod, and stable `@modelcontextprotocol/sdk@1.29.0` are recommended for Phase 1 (`01-RESEARCH.md` lines 44, 50, 84-86). Use `tsx` for development and smoke scripts, and use `node:test` instead of Vitest unless explicitly approved (`01-RESEARCH.md` lines 93, 103).

**Scripts to include:** `dev`, `build`, `start`, `typecheck`, `test`, and `smoke:mcp`.

### `package-lock.json` (config, batch)

**Analog:** none.

**Use research guidance:** Generate through npm after installing the approved dependencies. Do not hand-edit.

### `tsconfig.json` (config, transform)

**Analog:** none.

**Use research guidance:** Configure a strict TypeScript Node service that emits build output for Docker runtime. No local analog exists for module target, root dir, or output dir.

### `Dockerfile` (config, batch)

**Analog:** none.

**Use research guidance:** Target `node:24` for reproducible local runtime (`01-RESEARCH.md` line 454). The image should run the compiled service and avoid requiring OpenAI, SearXNG, or crawl4ai in Phase 1 (`01-RESEARCH.md` lines 48, 363).

### `docker-compose.yml` (config, request-response)

**Analog:** none.

**Compose port binding seed** (`01-RESEARCH.md` lines 401-415):
```yaml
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

### `.env.example` (config, request-response)

**Analog:** none.

**Use research guidance:** Include runtime and future-facing env vars, but Phase 1 code should only require the local host/port and result-limit values. Keep defaults aligned with `WEBSEARCH_DEFAULT_RESULTS=5` and `WEBSEARCH_MAX_RESULTS=20` (`01-RESEARCH.md` lines 48, 401-415).

### `README.md` (config, request-response)

**Analog:** none.

**Use research guidance:** Document Docker Compose startup, `/healthz`, the Streamable HTTP `/mcp` endpoint, and the SDK smoke script. Keep docs generic for local MCP clients and avoid Codex-specific assumptions (`01-CONTEXT.md` lines 20-24, 73-74).

### `src/config.ts` (utility, transform)

**Analog:** none.

**Use research guidance:** Centralize env parsing, defaults, and validation. The research recommends `src/config.ts` specifically for env parsing/defaults/validation (`01-RESEARCH.md` lines 180-183). Reject invalid max/default settings early.

### `src/http.ts` (route, request-response)

**Analog:** none.

**Streamable HTTP seed** (`01-RESEARCH.md` lines 203-226):
```typescript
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

**Security note:** Add explicit Host/Origin validation for localhost safety; research flags DNS rebinding mitigation as required for local MCP servers (`01-RESEARCH.md` lines 472-484).

### `src/index.ts` (config, request-response)

**Analog:** none.

**Use research guidance:** Keep this as the process entry point that loads config, builds the Express app, and starts listening. `01-RESEARCH.md` recommends `src/index.ts` as the process entry point (lines 180-189).

### `src/mcp/server.ts` (service, request-response)

**Analog:** none.

**Use research guidance:** Create the `McpServer` factory here and register the Phase 1 `search` tool. Streamable HTTP is the only MCP transport; do not add stdio or legacy SSE (`01-CONTEXT.md` lines 20-24; `01-RESEARCH.md` lines 198-201).

### `src/mcp/progress.ts` (utility, event-driven)

**Analog:** none.

**Progress seed** (`01-RESEARCH.md` lines 263-287):
```typescript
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

**Rule:** Emit exactly one Phase 1 progress notification before stub processing and only when a progress token exists (`01-RESEARCH.md` lines 265-266, 486).

### `src/mcp/tools/search.ts` (service, request-response)

**Analog:** none.

**Tool schema and result seed** (`01-RESEARCH.md` lines 229-260):
```typescript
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

**Validation policy:** Prefer rejecting `n > max` for Phase 1 because it proves validation deterministically (`01-RESEARCH.md` lines 445-448). Do not call SearXNG or crawl4ai in this phase (`01-CONTEXT.md` lines 73-74).

### `scripts/smoke-mcp.ts` (utility, request-response)

**Analog:** none.

**SDK smoke client seed** (`01-RESEARCH.md` lines 289-317):
```typescript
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

**Verification scope:** Smoke must prove initialize/connect, tools/list, tools/call, structured result, and `SEARCH_START` progress (`01-CONTEXT.md` lines 20-24).

### `test/search-tool.test.ts` (test, request-response)

**Analog:** none.

**Use research guidance:** Use `node:test` for deterministic stub and validation tests because Vitest is not recommended for Phase 1 (`01-RESEARCH.md` line 103). Cover query trimming/rejection, default `n=5`, max `n=20`, rejection above max, deterministic output, and no upstream dependency.

## Shared Patterns

### No Local Imports Pattern Yet

**Source:** none.
**Apply to:** all TypeScript files.

No project source exists yet, so the planner should establish the initial import style. Research examples use ESM-style imports and explicit `.js` paths for MCP SDK package exports where required by the SDK.

### Streamable HTTP Only

**Source:** `01-CONTEXT.md` lines 20-24; `01-RESEARCH.md` lines 198-201.
**Apply to:** `src/http.ts`, `src/mcp/server.ts`, `scripts/smoke-mcp.ts`, `README.md`.

Implement `/mcp` as the only MCP transport. Do not implement stdio, stdio wrappers, or legacy HTTP+SSE endpoints.

### Health Endpoint

**Source:** `01-CONTEXT.md` lines 20-24; `01-RESEARCH.md` lines 215-217.
**Apply to:** `src/http.ts`, `docker-compose.yml`, `README.md`.

Use a separate non-MCP health endpoint such as `/healthz` for Docker and developer checks.

### Input Validation

**Source:** `01-RESEARCH.md` lines 240-243, 475, 485.
**Apply to:** `src/config.ts`, `src/mcp/tools/search.ts`, `test/search-tool.test.ts`.

Use Zod for `query` and `n`, centralize defaults and maximum values from env, and reject malformed values before stub processing.

### Progress Emission

**Source:** `01-RESEARCH.md` lines 263-287.
**Apply to:** `src/mcp/progress.ts`, `src/mcp/tools/search.ts`, `scripts/smoke-mcp.ts`.

Only emit `notifications/progress` when the client request includes `_meta.progressToken`; the Phase 1 stage is `SEARCH_START`.

### Local Exposure Boundary

**Source:** `01-CONTEXT.md` line 22; `01-RESEARCH.md` lines 401-415, 472-484.
**Apply to:** `docker-compose.yml`, `src/http.ts`, `README.md`.

Publish the host port on `127.0.0.1` and rely on Docker Compose service DNS for container-to-container reachability. Validate Host/Origin for local server safety.

## No Analog Found

All planned files lack local source analogs.

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `package.json` | config | batch | No package manifest exists. |
| `package-lock.json` | config | batch | No package lock exists. |
| `tsconfig.json` | config | transform | No TypeScript config exists. |
| `Dockerfile` | config | batch | No Docker runtime files exist. |
| `docker-compose.yml` | config | request-response | No Compose file exists. |
| `.env.example` | config | request-response | No env example exists. |
| `README.md` | config | request-response | No README exists. |
| `src/config.ts` | utility | transform | No `src/` directory exists. |
| `src/http.ts` | route | request-response | No HTTP server exists. |
| `src/index.ts` | config | request-response | No process entry point exists. |
| `src/mcp/server.ts` | service | request-response | No MCP server exists. |
| `src/mcp/progress.ts` | utility | event-driven | No progress helper exists. |
| `src/mcp/tools/search.ts` | service | request-response | No MCP tools exist. |
| `scripts/smoke-mcp.ts` | utility | request-response | No smoke scripts exist. |
| `test/search-tool.test.ts` | test | request-response | No tests exist. |

## Metadata

**Analog search scope:** repository root; searched `rg --files`, `find . -maxdepth 3` for source/config files, and project skill directories `.codex/skills` / `.agents/skills`.
**Files scanned:** 8 planning/project files plus repository file listing.
**Source analog count:** 0.
**Pattern extraction date:** 2026-05-27.

## PATTERN MAPPING COMPLETE

**Phase:** 01 - mcp-runtime-foundation
**Files classified:** 15
**Analogs found:** 0 / 15

### Coverage

- Files with exact analog: 0
- Files with role-match analog: 0
- Files with no analog: 15

### Key Patterns Identified

- No implementation patterns exist yet; Phase 1 must establish the first TypeScript/Node project structure.
- Streamable HTTP is the only MCP transport for Phase 1; `/healthz` is separate from `/mcp`.
- Search is a deterministic stub with Zod validation, structured content, and one `SEARCH_START` progress notification when requested.
- Docker Compose should bind host access to `127.0.0.1` while allowing Compose service-name access for other local containers.

### File Created

`.planning/phases/01-mcp-runtime-foundation/01-PATTERNS.md`

### Ready for Planning

Pattern mapping complete. Planner can now reference the no-analog classifications and research-backed seed patterns in PLAN.md files.
