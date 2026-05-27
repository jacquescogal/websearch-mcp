# Phase 2: Safe Search, Reranking, and Local Privacy Rotation - Pattern Map

**Mapped:** 2026-05-27
**Files analyzed:** 18 new/modified files
**Analogs found:** 15 / 18

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/config.ts` | config | transform | `src/config.ts` | exact |
| `src/mcp/tools/search.ts` | route/controller | request-response | `src/mcp/tools/search.ts` | exact |
| `src/search/pipeline.ts` | service/orchestrator | request-response | `src/mcp/tools/search.ts` | partial |
| `src/search/types.ts` | model | transform | `src/mcp/tools/search.ts` | role-match |
| `src/search/searxng-client.ts` | service | request-response | `src/http.ts` | partial |
| `src/search/rerank-schema.ts` | model/utility | transform | `src/mcp/tools/search.ts` | role-match |
| `src/search/reranker.ts` | service | request-response | `src/config.ts` | partial |
| `src/search/privacy-rotation.ts` | service/store | event-driven | none | none |
| `src/prompts/rerank.ts` | config/utility | transform | none | none |
| `test/search-tool.test.ts` | test | request-response | `test/search-tool.test.ts` | exact |
| `test/searxng-client.test.ts` | test | request-response | `test/http.test.ts` | role-match |
| `test/reranker.test.ts` | test | request-response | `test/search-tool.test.ts` | role-match |
| `test/privacy-rotation.test.ts` | test | event-driven | `test/search-tool.test.ts` | partial |
| `docker-compose.yml` | config | service orchestration | `docker-compose.yml` | exact |
| `searxng/settings.yml` | config | service orchestration | `docker-compose.yml` | partial |
| `.env.example` | config | transform | `.env.example` | exact |
| `package.json` | config | dependency graph | `package.json` | exact |
| `package-lock.json` | config | dependency graph | `package-lock.json` | exact |

## Pattern Assignments

### `src/config.ts` (config, transform)

**Analog:** `src/config.ts`

**Exports and config shape pattern** (lines 1-8):
```typescript
export type RuntimeConfig = {
  host: string;
  port: number;
  defaultResults: number;
  maxResults: number;
  allowedHosts: string[];
  allowedOrigins: string[];
};
```

**Default constants pattern** (lines 10-16):
```typescript
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 3000;
const DEFAULT_RESULTS = 5;
const DEFAULT_MAX_RESULTS = 20;
const HARD_MAX_RESULTS = 20;
const DEFAULT_ALLOWED_HOSTS = ["127.0.0.1", "localhost", "mcp-server", "websearch-mcp"];
const DEFAULT_ALLOWED_ORIGINS = ["http://127.0.0.1", "http://localhost"];
```

**Parsing and validation pattern** (lines 18-55):
```typescript
export function loadConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const host = env.WEBSEARCH_MCP_HOST?.trim() || DEFAULT_HOST;
  const port = parseIntegerEnv(env.WEBSEARCH_MCP_PORT, "WEBSEARCH_MCP_PORT", DEFAULT_PORT);
  const defaultResults = parseIntegerEnv(
    env.WEBSEARCH_DEFAULT_RESULTS,
    "WEBSEARCH_DEFAULT_RESULTS",
    DEFAULT_RESULTS
  );
  const maxResults = parseIntegerEnv(
    env.WEBSEARCH_MAX_RESULTS,
    "WEBSEARCH_MAX_RESULTS",
    DEFAULT_MAX_RESULTS
  );

  if (port < 1 || port > 65535) {
    throw new Error("WEBSEARCH_MCP_PORT must be an integer from 1 through 65535");
  }
  if (defaultResults < 1) {
    throw new Error("WEBSEARCH_DEFAULT_RESULTS must be at least 1");
  }
  if (maxResults < 1) {
    throw new Error("WEBSEARCH_MAX_RESULTS must be at least 1");
  }
  if (maxResults > HARD_MAX_RESULTS) {
    throw new Error(`WEBSEARCH_MAX_RESULTS cannot exceed ${HARD_MAX_RESULTS}`);
  }
  if (defaultResults > maxResults) {
    throw new Error("WEBSEARCH_DEFAULT_RESULTS cannot exceed WEBSEARCH_MAX_RESULTS");
  }

  return {
    host,
    port,
    defaultResults,
    maxResults,
    allowedHosts: parseCsvEnv(env.WEBSEARCH_ALLOWED_HOSTS, DEFAULT_ALLOWED_HOSTS),
    allowedOrigins: parseCsvEnv(env.WEBSEARCH_ALLOWED_ORIGINS, DEFAULT_ALLOWED_ORIGINS)
  };
}
```

**Helper style pattern** (lines 58-80):
```typescript
function parseIntegerEnv(value: string | undefined, name: string, fallback: number): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new Error(`${name} must be an integer`);
  }

  return parsed;
}

function parseCsvEnv(value: string | undefined, fallback: string[]): string[] {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}
```

**Apply to Phase 2:** Extend `RuntimeConfig` in the same file with SearXNG URL, search timeout, OpenAI API key/model/timeout/concurrency, rerank candidate cap, request timeout, and fixed privacy rotation interval. Keep startup errors explicit. Do not expose a runtime config knob that can downgrade `safesearch=2`.

---

### `src/mcp/tools/search.ts` (route/controller, request-response)

**Analog:** `src/mcp/tools/search.ts`

**Import pattern** (lines 1-5):
```typescript
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { RuntimeConfig } from "../../config.js";
import { notifySearchStart } from "../progress.js";
```

**Input schema pattern** (lines 32-45):
```typescript
export function createSearchInputSchema(config: {
  defaultResults: number;
  maxResults: number;
}) {
  return z.object({
    query: z.string().trim().min(1, "query must be a non-empty string"),
    n: z
      .number()
      .int("n must be an integer")
      .min(1, "n must be at least 1")
      .max(config.maxResults, `n must be no greater than ${config.maxResults}`)
      .default(config.defaultResults)
  });
}
```

**Tool registration and response pattern** (lines 61-88):
```typescript
export function registerSearchTool(server: McpServer, config: RuntimeConfig): void {
  const inputSchema = createSearchInputSchema({
    defaultResults: config.defaultResults,
    maxResults: config.maxResults
  });

  server.registerTool(
    "search",
    {
      title: "Search",
      description: "Return deterministic local search results for MCP runtime verification.",
      inputSchema
    },
    async (input, extra) => {
      await notifySearchStart(extra);
      const response = buildSearchResponse(input);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(response)
          }
        ],
        structuredContent: response
      };
    }
  );
}
```

**Apply to Phase 2:** Keep `createSearchInputSchema` behavior. Replace the deterministic runtime path with a pipeline call after `notifySearchStart(extra)`. Preserve the dual MCP result shape: text JSON plus `structuredContent`.

---

### `src/search/pipeline.ts` (service/orchestrator, request-response)

**Analog:** `src/mcp/tools/search.ts`

**Use these local patterns:**
- Import project modules with explicit `.js` extensions as in `src/mcp/tools/search.ts` lines 4-5.
- Accept validated `SearchInput` from the tool boundary rather than revalidating MCP input.
- Return a serializable response object that the MCP handler can place directly in `structuredContent`, matching `src/mcp/tools/search.ts` lines 78-86.

**Core response assembly pattern** (lines 47-58):
```typescript
export function buildSearchResponse(input: SearchInput): SearchResponse {
  return {
    query: input.query,
    count: input.n,
    results: Array.from({ length: input.n }, (_, index) =>
      buildDeterministicResult(input.query, index + 1)
    ),
    meta: {
      upstream: "none",
      mode: "deterministic"
    }
  };
}
```

**Apply to Phase 2:** Build the response from `searxng-client -> reranker -> invariant validation`, not deterministic generation. Include `meta.reranking.selected`, `meta.reranking.rejected`, upstream metadata, and `crawlCandidates` derived only from reranked selected candidates.

---

### `src/search/types.ts` (model, transform)

**Analog:** `src/mcp/tools/search.ts`

**Existing exported type style** (lines 9-30):
```typescript
export type SearchInput = {
  query: string;
  n: number;
};

export type SearchResult = {
  rank: number;
  title: string;
  url: string;
  snippet: string;
  source: "deterministic-stub";
};

export type SearchResponse = {
  query: string;
  count: number;
  results: SearchResult[];
  meta: {
    upstream: "none";
    mode: "deterministic";
  };
};
```

**Apply to Phase 2:** Move or extend these contracts into `src/search/types.ts` if the planner chooses the research structure. Keep exported `type` aliases for DTOs such as `SearxngCandidate`, `RerankDecision`, `RankedSearchResult`, `CrawlCandidate`, and `SearchPipelineResponse`.

---

### `src/search/searxng-client.ts` (service, request-response)

**Analog:** `src/http.ts` for request/response error style; no outbound HTTP service analog exists.

**Import and typed function pattern** (lines 1-9):
```typescript
import type { Server } from "node:http";

import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type Express, type NextFunction, type Request, type Response } from "express";

import type { RuntimeConfig } from "./config.js";
import { createWebsearchMcpServer } from "./mcp/server.js";

export function createHttpApp(config: RuntimeConfig): Express {
```

**Clear HTTP failure response pattern** (lines 36-48):
```typescript
} catch (error) {
  if (!res.headersSent) {
    res.status(500).json({
      jsonrpc: "2.0",
      error: {
        code: -32603,
        message: "Internal server error"
      },
      id: null
    });
  }
  console.error("MCP request failed", error);
}
```

**Apply to Phase 2:** Use native `fetch` with `AbortSignal.timeout(config.searchTimeoutMs)`. Construct the SearXNG URL internally with `q`, `format=json`, and hard-forced `safesearch=2`. Throw clear errors on non-OK responses and malformed JSON. Do not accept safe-search or base URL from tool input.

---

### `src/search/rerank-schema.ts` (model/utility, transform)

**Analog:** `src/mcp/tools/search.ts`

**Zod schema style** (lines 36-44):
```typescript
return z.object({
  query: z.string().trim().min(1, "query must be a non-empty string"),
  n: z
    .number()
    .int("n must be an integer")
    .min(1, "n must be at least 1")
    .max(config.maxResults, `n must be no greater than ${config.maxResults}`)
    .default(config.defaultResults)
});
```

**Apply to Phase 2:** Define a root `z.object({ selected, rejected })` schema for OpenAI Structured Outputs. Keep all fields required. Add exported TypeScript types using `z.infer` if useful, matching the existing Zod-first convention.

---

### `src/search/reranker.ts` (service, request-response)

**Analog:** `src/config.ts` for explicit validation and errors; no model-service analog exists.

**Validation failure pattern** (lines 32-46):
```typescript
if (port < 1 || port > 65535) {
  throw new Error("WEBSEARCH_MCP_PORT must be an integer from 1 through 65535");
}
if (defaultResults < 1) {
  throw new Error("WEBSEARCH_DEFAULT_RESULTS must be at least 1");
}
if (maxResults < 1) {
  throw new Error("WEBSEARCH_MAX_RESULTS must be at least 1");
}
if (maxResults > HARD_MAX_RESULTS) {
  throw new Error(`WEBSEARCH_MAX_RESULTS cannot exceed ${HARD_MAX_RESULTS}`);
}
if (defaultResults > maxResults) {
  throw new Error("WEBSEARCH_DEFAULT_RESULTS cannot exceed WEBSEARCH_MAX_RESULTS");
}
```

**Apply to Phase 2:** Require `OPENAI_API_KEY` and `WEBSEARCH_OPENAI_RERANK_MODEL` before the real rerank path. Use official `openai` SDK `responses.parse` and fail clearly on SDK errors, timeouts, malformed outputs, unknown candidate IDs, duplicate selected IDs, rank gaps, or selected/rejected overlap. Do not call `buildSearchResponse` or original-order fallback.

---

### `src/search/privacy-rotation.ts` (service/store, event-driven)

**Analog:** none.

**Use local style from `src/config.ts`:**
- Named exported functions/classes.
- Small pure helpers for parsing/derivation.
- Explicit errors when state cannot be created.

**Research pattern to copy from `02-RESEARCH.md` Pattern 3:**
```typescript
const ROTATION_INTERVAL_MS = 60 * 60 * 1000;

export function currentRotationBucket(now = Date.now()): number {
  return Math.floor(now / ROTATION_INTERVAL_MS);
}

export class PrivacyRotationStore {
  private state: PrivacyRotationState | undefined;

  current(now = Date.now()): PrivacyRotationState {
    const bucket = currentRotationBucket(now);
    if (!this.state || this.state.bucket !== bucket) {
      this.state = createRotationState(bucket);
    }
    return this.state;
  }
}
```

**Apply to Phase 2:** Rotate only local state: generation ID, local session ID/cookie jar abstraction, user-agent profile, cache namespace, and bounded delay profile. Avoid proxy/VPN/Tor/CAPTCHA/paywall bypass terms in code, comments, and docs.

---

### `src/prompts/rerank.ts` (config/utility, transform)

**Analog:** none.

**Use project conventions:**
- ESM export with explicit named constant/function.
- No raw secrets or environment access in the prompt file.
- Prompt policy belongs in developer instructions, while query/candidates remain data passed by `src/search/reranker.ts`.

**Research guidance to copy:** Developer instructions must say preserve `safesearch=2`, rank only provided candidate IDs, do not invent candidates, reject duplicates/search artifacts, return selected and rejected metadata, and do not use browsing or external knowledge beyond candidate metadata.

---

### `test/search-tool.test.ts` (test, request-response)

**Analog:** `test/search-tool.test.ts`

**Import pattern** (lines 1-9):
```typescript
import assert from "node:assert/strict";
import { test } from "node:test";

import { loadConfig } from "../src/config.js";
import {
  buildSearchResponse,
  createSearchInputSchema,
  notifySearchStart
} from "../src/mcp/tools/search.js";
```

**Validation test pattern** (lines 16-38):
```typescript
test("rejects a blank query", () => {
  assert.throws(() => schema.parse({ query: "   " }), /query/i);
});

test("trims query and accepts explicit n", () => {
  const parsed = schema.parse({ query: "  mcp runtime  ", n: 2 });

  assert.deepEqual(parsed, { query: "mcp runtime", n: 2 });
});

test("defaults n to five when omitted", () => {
  const parsed = schema.parse({ query: "mcp runtime" });

  assert.equal(parsed.n, 5);
});

test("rejects n above the configured maximum", () => {
  assert.throws(() => schema.parse({ query: "mcp runtime", n: 21 }), /20/);
});

test("rejects configured max results above the hard v1 cap", () => {
  assert.throws(() => loadConfig({ WEBSEARCH_MAX_RESULTS: "21" }), /cannot exceed 20/);
});
```

**Progress test pattern** (lines 55-89):
```typescript
test("emits SEARCH_START once when a progress token is present", async () => {
  const notifications: unknown[] = [];

  await notifySearchStart({
    _meta: { progressToken: "search-1" },
    sendNotification: async (notification: unknown) => {
      notifications.push(notification);
    }
  });

  assert.equal(notifications.length, 1);
  assert.deepEqual(notifications[0], {
    method: "notifications/progress",
    params: {
      progressToken: "search-1",
      progress: 1,
      total: 1,
      message: "SEARCH_START",
      _meta: { stage: "SEARCH_START" }
    }
  });
});
```

**Apply to Phase 2:** Keep existing schema/progress tests. Replace deterministic output assertions with injectable pipeline/client doubles that verify the tool returns real pipeline structured output and fails clearly when reranking fails.

---

### `test/searxng-client.test.ts` (test, request-response)

**Analog:** `test/http.test.ts`

**Async test and local server pattern** (lines 17-29):
```typescript
test("GET /healthz returns service health", async () => {
  const server = await listen();
  try {
    const response = await fetch(`${server.url}/healthz`);
    const body = (await response.json()) as { service?: unknown; status?: unknown };

    assert.equal(response.status, 200);
    assert.equal(body.service, "websearch-mcp");
    assert.equal(body.status, "healthy");
  } finally {
    await server.close();
  }
});
```

**Local server helper pattern** (lines 61-88):
```typescript
async function listen(): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  const app = createHttpApp(config);
  const server: Server = app.listen(0, "127.0.0.1");

  await new Promise<void>((resolve) => {
    server.once("listening", resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address === "object");

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      })
  };
}
```

**Apply to Phase 2:** Use a local test HTTP server or injected `fetch` function to assert the actual request contains `format=json` and `safesearch=2`. Include non-OK response, malformed JSON, and candidate normalization tests.

---

### `test/reranker.test.ts` (test, request-response)

**Analog:** `test/search-tool.test.ts`

**Assertions style pattern** (lines 40-53):
```typescript
test("builds deterministic structured search output", () => {
  const response = buildSearchResponse({ query: "mcp runtime", n: 2 });

  assert.equal(response.query, "mcp runtime");
  assert.equal(response.count, 2);
  assert.equal(response.results.length, 2);
  assert.deepEqual(
    response.results.map((result) => result.rank),
    [1, 2]
  );
  assert.equal(response.results[0]?.title, "Deterministic result 1 for mcp runtime");
  assert.equal(response.results[0]?.url, "https://example.local/search/mcp-runtime/1");
  assert.equal(response.meta.upstream, "none");
});
```

**Apply to Phase 2:** Test schema parsing and post-parse invariants with fake OpenAI clients. Required cases: valid selected/rejected metadata, missing API key/model failure, SDK error failure, timeout failure, unknown candidate ID, duplicate selected ID, non-contiguous ranks, and selected/rejected overlap.

---

### `test/privacy-rotation.test.ts` (test, event-driven)

**Analog:** `test/search-tool.test.ts`

**Synchronous unit test style** (lines 16-34):
```typescript
test("rejects a blank query", () => {
  assert.throws(() => schema.parse({ query: "   " }), /query/i);
});

test("trims query and accepts explicit n", () => {
  const parsed = schema.parse({ query: "  mcp runtime  ", n: 2 });

  assert.deepEqual(parsed, { query: "mcp runtime", n: 2 });
});

test("defaults n to five when omitted", () => {
  const parsed = schema.parse({ query: "mcp runtime" });

  assert.equal(parsed.n, 5);
});
```

**Apply to Phase 2:** Test pure bucket math with explicit timestamps, stable state within one hour, new state after one hour, generated IDs changing by bucket, and no proxy/evasion fields exposed in returned state.

---

### `docker-compose.yml` (config, service orchestration)

**Analog:** `docker-compose.yml`

**Service env interpolation pattern** (lines 1-13):
```yaml
services:
  mcp-server:
    build:
      context: .
    environment:
      WEBSEARCH_MCP_HOST: "0.0.0.0"
      WEBSEARCH_MCP_PORT: "3000"
      WEBSEARCH_DEFAULT_RESULTS: "${WEBSEARCH_DEFAULT_RESULTS:-5}"
      WEBSEARCH_MAX_RESULTS: "${WEBSEARCH_MAX_RESULTS:-20}"
      WEBSEARCH_ALLOWED_HOSTS: "${WEBSEARCH_ALLOWED_HOSTS:-127.0.0.1,localhost,mcp-server,websearch-mcp}"
      WEBSEARCH_ALLOWED_ORIGINS: "${WEBSEARCH_ALLOWED_ORIGINS:-http://127.0.0.1,http://localhost}"
    ports:
      - "${WEBSEARCH_BIND_HOST:-127.0.0.1}:${WEBSEARCH_MCP_PORT:-3000}:3000"
```

**Healthcheck pattern** (lines 14-25):
```yaml
healthcheck:
  test:
    [
      "CMD",
      "node",
      "-e",
      "const port = process.env.WEBSEARCH_MCP_PORT || '3000'; fetch('http://127.0.0.1:' + port + '/healthz').then((response) => { if (!response.ok) process.exit(1); }).catch(() => process.exit(1));"
    ]
  interval: 10s
  timeout: 3s
  start_period: 5s
  retries: 3
```

**Apply to Phase 2:** Add a `searxng` service on the Compose network and pass `WEBSEARCH_SEARXNG_URL` to `mcp-server` using the same interpolation style. Mount repo-owned SearXNG settings that enable JSON search format.

---

### `searxng/settings.yml` (config, service orchestration)

**Analog:** `docker-compose.yml` is only a partial YAML analog.

**Apply to Phase 2:** New file should be minimal and repo-owned. It must enable JSON responses for SearXNG Search API and align safe defaults with the hard-forced client request. Planner should use `02-RESEARCH.md` Pitfall 1 guidance for exact settings because no SearXNG config analog exists in the codebase.

---

### `.env.example` (config, transform)

**Analog:** `.env.example`

**Existing variable grouping pattern** (lines 1-31):
```dotenv
# Phase 1 local runtime
WEBSEARCH_BIND_HOST=127.0.0.1
WEBSEARCH_MCP_HOST=127.0.0.1
WEBSEARCH_MCP_PORT=3000
WEBSEARCH_DEFAULT_RESULTS=5
WEBSEARCH_MAX_RESULTS=20
WEBSEARCH_ALLOWED_HOSTS=127.0.0.1,localhost,mcp-server,websearch-mcp
WEBSEARCH_ALLOWED_ORIGINS=http://127.0.0.1,http://localhost

# Future search integration
WEBSEARCH_SEARXNG_URL=http://searxng:8080
WEBSEARCH_SEARXNG_SAFESEARCH=2
WEBSEARCH_SEARCH_TIMEOUT_MS=10000

# Future crawl integration
WEBSEARCH_CRAWL4AI_URL=http://crawl4ai:11235
WEBSEARCH_CRAWL_TIMEOUT_MS=20000
WEBSEARCH_CRAWL_CONCURRENCY=3
WEBSEARCH_CRAWL_MAX_PAGES=5

# Future OpenAI relevance and noise-reduction integration
OPENAI_API_KEY=
WEBSEARCH_OPENAI_RERANK_MODEL=
WEBSEARCH_OPENAI_NOISE_MODEL=
WEBSEARCH_OPENAI_TIMEOUT_MS=30000
WEBSEARCH_OPENAI_CONCURRENCY=2

# Future pipeline limits
WEBSEARCH_RERANK_CANDIDATES=10
WEBSEARCH_REQUEST_TIMEOUT_MS=60000
WEBSEARCH_PIPELINE_CONCURRENCY=2
```

**Apply to Phase 2:** Promote search/rerank variables from "Future" to active Phase 2 docs. Keep `WEBSEARCH_SEARXNG_SAFESEARCH=2` documented if desired, but runtime must ignore weaker values and hard-force request `safesearch=2`.

---

### `package.json` and `package-lock.json` (config, dependency graph)

**Analog:** `package.json`

**Dependency/script pattern** (lines 10-28):
```json
"scripts": {
  "dev": "tsx watch src/index.ts",
  "build": "tsc -p tsconfig.json",
  "start": "node dist/src/index.js",
  "typecheck": "tsc -p tsconfig.json --noEmit",
  "test": "node --import tsx --test test/*.test.ts",
  "smoke:mcp": "tsx scripts/smoke-mcp.ts"
},
"dependencies": {
  "@modelcontextprotocol/sdk": "1.29.0",
  "express": "5.2.1",
  "zod": "4.4.3"
},
"devDependencies": {
  "@types/express": "5.0.6",
  "@types/node": "25.9.1",
  "tsx": "4.22.3",
  "typescript": "6.0.3"
}
```

**Apply to Phase 2:** Add `openai` as a runtime dependency using the version selected by research (`6.39.0` as of 2026-05-27). Update `package-lock.json` through npm, not manual editing. Keep the existing `node:test` script pattern.

## Shared Patterns

### MCP Structured Tool Responses

**Source:** `src/mcp/tools/search.ts` lines 78-86  
**Apply to:** `src/mcp/tools/search.ts`, `src/search/pipeline.ts`, `test/search-tool.test.ts`

```typescript
return {
  content: [
    {
      type: "text",
      text: JSON.stringify(response)
    }
  ],
  structuredContent: response
};
```

### Progress Emission Guard

**Source:** `src/mcp/progress.ts` lines 16-31  
**Apply to:** `src/mcp/tools/search.ts`

```typescript
export async function notifySearchStart(extra: ProgressContext): Promise<void> {
  const progressToken = extra._meta?.progressToken;
  if (progressToken === undefined) {
    return;
  }

  await extra.sendNotification({
    method: "notifications/progress",
    params: {
      progressToken,
      progress: 1,
      total: 1,
      message: ProgressStage.SearchStart,
      _meta: { stage: ProgressStage.SearchStart } as Record<string, unknown>
    }
  } as ServerNotification);
}
```

### MCP Server Registration Boundary

**Source:** `src/mcp/server.ts` lines 6-14  
**Apply to:** `src/mcp/tools/search.ts`

```typescript
export function createWebsearchMcpServer(config: RuntimeConfig): McpServer {
  const server = new McpServer({
    name: "websearch-mcp",
    version: "0.1.0"
  });

  registerSearchTool(server, config);

  return server;
}
```

### Per-Request MCP Server Lifecycle

**Source:** `src/http.ts` lines 23-35  
**Apply to:** Any planner changes that consider dependency injection into MCP server/tool creation.

```typescript
app.post("/mcp", async (req, res) => {
  const server = createWebsearchMcpServer(config);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });

  try {
    await server.connect(transport);
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await transport.handleRequest(req, res, req.body);
```

### Local Host/Origin Guard

**Source:** `src/http.ts` lines 72-90  
**Apply to:** Keep unchanged unless planner must thread dependencies through `createHttpApp`.

```typescript
function validateLocalMcpRequest(config: RuntimeConfig) {
  const allowedHosts = new Set(config.allowedHosts.map(normalizeHostValue));
  const allowedOrigins = new Set(config.allowedOrigins.map(normalizeOriginValue));

  return (req: Request, res: Response, next: NextFunction): void => {
    const host = req.headers.host;
    if (!host || !allowedHosts.has(normalizeHostValue(host))) {
      res.status(403).json({ error: "Host not allowed" });
      return;
    }

    const origin = req.headers.origin;
    if (origin && !allowedOrigins.has(normalizeOriginValue(origin))) {
      res.status(403).json({ error: "Origin not allowed" });
      return;
    }

    next();
  };
}
```

### Test Server Cleanup

**Source:** `test/http.test.ts` lines 61-88  
**Apply to:** HTTP-backed SearXNG client tests.

```typescript
async function listen(): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  const app = createHttpApp(config);
  const server: Server = app.listen(0, "127.0.0.1");

  await new Promise<void>((resolve) => {
    server.once("listening", resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address === "object");

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      })
  };
}
```

## No Analog Found

Files with no close match in the codebase. Planner should use `02-RESEARCH.md` and `02-AI-SPEC.md` patterns for these.

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/search/privacy-rotation.ts` | service/store | event-driven | No existing time-bucketed local state store exists. |
| `src/prompts/rerank.ts` | config/utility | transform | No existing prompt or model-instruction module exists. |
| `searxng/settings.yml` | config | service orchestration | No SearXNG settings file exists yet. |

## Metadata

**Analog search scope:** `src/**/*.ts`, `test/**/*.ts`, `scripts/**/*.ts`, `docker-compose.yml`, `.env.example`, `package.json`, `README.md`  
**Files scanned:** 14 project files plus 3 phase artifacts  
**Pattern extraction date:** 2026-05-27  
**Project skills:** No project-local `.codex/skills` or `.agents/skills` files were present.  
**Source artifacts read:** `02-CONTEXT.md`, `02-AI-SPEC.md`, `02-RESEARCH.md`, `AGENTS.md`, and all files listed in the pattern mapping request.
