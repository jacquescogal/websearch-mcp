# Phase 2: Safe Search, Reranking, and Local Privacy Rotation - Research

**Researched:** 2026-05-27
**Domain:** TypeScript MCP search pipeline, SearXNG Search API, OpenAI Responses API structured reranking, local privacy rotation
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

### Safe-Search Enforcement

- **D-01:** SearXNG safe search must be hard-forced to `safesearch=2` on every search request in Phase 2. Do not allow clients, request parameters, or weaker configuration to downgrade this behavior.
- **D-02:** Existing `n` behavior carries forward: default final result count is `5`, configurable maximum remains capped at `20`, and requests above the configured maximum must not expand work beyond the cap.

### Reranking Metadata

- **D-03:** Phase 2 should expose full reranking metadata for debugging. This includes enough selected and rejected candidate metadata to explain ordering, not just final numeric scores.
- **D-04:** Reranking must happen before crawl candidate selection. Results outside the reranked top candidate set should not be handed to later crawl work.

### OpenAI Failure Behavior

- **D-05:** If the configured OpenAI reranker model, API key, or model call is unavailable, Phase 2 search should fail clearly. Do not silently fall back to deterministic ranking for local development.
- **D-06:** Test doubles or mocks may be used inside automated tests, but the runtime behavior should not pretend reranking succeeded when the model layer is unavailable.

### Local Privacy Rotation

- **D-07:** Phase 2 local privacy rotation should rotate on a fixed one-hour interval.
- **D-08:** The rotation is local-first and safety-bounded. It must not be framed or implemented as proxying, evasion, bypassing access controls, paywalls, CAPTCHAs, or site restrictions.
- **D-09:** Planning should choose concrete local state affected by the one-hour rotation in sympathy with existing configuration and requirements, while staying within the one-hour fixed-interval decision. The roadmap examples include session identifiers, cookies, user agent selection, cache state, and timing within configured safety limits.

### the agent's Discretion

The agent may choose module boundaries, SearXNG client implementation details, OpenAI SDK/wrapper shape, exact metadata field names, timeout handling, and test fixture structure during planning, as long as the decisions above and project requirements are preserved.

### Deferred Ideas (OUT OF SCOPE)

None - discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SRCH-01 | Server queries SearXNG for web search results. | Use SearXNG `/search` with `q` and `format=json`; SearXNG supports GET and POST on `/` and `/search`. [CITED: https://docs.searxng.org/dev/search_api.html] |
| SRCH-02 | Server enforces `safesearch=2` for SearXNG search requests by default. | SearXNG `safesearch` accepts `0`, `1`, and `2`, where settings docs define `2` as strict; force the request parameter to `2`. [CITED: https://docs.searxng.org/admin/settings/settings_search.html] |
| SRCH-03 | Server defaults to `n=5` final results when the client omits count. | Existing `createSearchInputSchema` defaults `n` from `config.defaultResults`, and `loadConfig` defaults `WEBSEARCH_DEFAULT_RESULTS` to `5`. [VERIFIED: codebase grep] |
| SRCH-04 | Server allows custom result count up to configured maximum. | Existing Zod schema accepts `n` up to `config.maxResults`; keep this contract. [VERIFIED: codebase grep] |
| SRCH-05 | Server rejects or clamps requested result counts above configured max of 20. | Existing config rejects `WEBSEARCH_MAX_RESULTS > 20`, and schema rejects `n > maxResults`; preserve rejection semantics. [VERIFIED: codebase grep] |
| RANK-01 | Server reranks raw SearXNG results before page scraping. | Pipeline should normalize raw SearXNG candidates, call OpenAI reranker, then expose only reranked top candidates for later crawl. [CITED: 02-AI-SPEC.md] |
| RANK-02 | Server uses configurable OpenAI GPT-5.4 mini-class model for reranking. | Use official `openai` TypeScript SDK and require `WEBSEARCH_OPENAI_RERANK_MODEL`; do not hard-code a guessed model ID. [CITED: 02-AI-SPEC.md] [CITED: https://github.com/openai/openai-node] |
| RANK-03 | Server returns ranking rationale or score metadata sufficient for debugging order. | Structured Outputs should include selected and rejected candidate metadata with score/reason fields. [CITED: 02-CONTEXT.md] [CITED: https://developers.openai.com/api/docs/guides/structured-outputs] |
| RANK-04 | Server avoids crawling results outside reranked top candidate set. | Phase 2 should expose `crawlCandidates` from selected ranked IDs only; actual crawl remains Phase 3. [CITED: 02-CONTEXT.md] |
| PRIV-01 | Server supports local rotation of SearXNG and crawler session identifiers. | Implement local hourly `PrivacyRotationState` generation IDs and cookie/session reset hooks; crawler-facing state is prepared but crawl execution stays Phase 3. [CITED: 02-CONTEXT.md] |
| PRIV-02 | Server supports local rotation/reset of cookies, user agents, cache state, and request timing within safe bounds. | Rotate local cookie jar, local request user-agent choice, local cache namespace, and bounded delay profile every hour; do not promise proxy or upstream-engine identity rotation. [CITED: 02-CONTEXT.md] [CITED: https://docs.searxng.org/admin/settings/settings_outgoing.html] |
| PRIV-04 | Server respects configured rate limits and fails clearly when privacy rotation cannot complete. | Keep rate-limit/timing controls explicit; SearXNG docs treat excessive automated traffic and API usage as bot-detection/rate-limit concerns. [CITED: https://docs.searxng.org/admin/searx.limiter] |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- The project is a local-first MCP server for web search and scraping, using SearXNG for search, crawl4ai for scraping, and an OpenAI relevance layer. [CITED: AGENTS.md]
- Docker launch is required for local development and reuse by other local projects. [CITED: AGENTS.md]
- SearXNG is required for search, and crawl4ai is required for later website scraping. [CITED: AGENTS.md]
- SearXNG requests must use `safesearch=2` by default. [CITED: AGENTS.md]
- Default `n` is `5`, and configurable max is `20` for now. [CITED: AGENTS.md]
- Reranking/noise reduction use configurable OpenAI GPT-5.4 mini-class model IDs. [CITED: AGENTS.md]
- MCP server must emit structured progress tokens for clients that stream UI progress. [CITED: AGENTS.md]
- v1 privacy rotation is local only and must not present as evasion or proxy behavior. [CITED: AGENTS.md]
- Performance controls must limit concurrency, cap expensive operations, stream progress promptly, and avoid scraping more pages than needed. [CITED: AGENTS.md]
- Do not make direct repo edits outside a GSD workflow unless explicitly bypassed; this artifact is produced inside the requested GSD research workflow. [CITED: AGENTS.md]

## Summary

Phase 2 should replace the deterministic search stub with a linear, bounded pipeline: MCP input validation -> `SEARCH_START` progress -> SearXNG JSON search with hard-forced `safesearch=2` -> candidate normalization -> OpenAI Responses API structured rerank -> invariant validation -> structured search response with selected/rejected ranking metadata. [VERIFIED: codebase grep] [CITED: https://docs.searxng.org/dev/search_api.html] [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]

The primary implementation risk is not the HTTP call; it is preserving hard safety and contract boundaries. SearXNG JSON output requires `format=json` and the instance must enable JSON in `settings.yml`; OpenAI Structured Outputs require a root object schema and required fields; MCP progress notifications should only be sent when the client supplies a progress token and progress values must increase. [CITED: https://docs.searxng.org/dev/search_api.html] [CITED: https://docs.searxng.org/admin/settings/settings_search.html] [CITED: https://developers.openai.com/api/docs/guides/structured-outputs] [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md]

Local privacy rotation should be implemented as explicit local state rotation, not network egress rotation. Rotate generation ID, local cookie jar/session state, selected local request user-agent profile, local cache namespace, and bounded delay profile every hour; fail clearly if rotation state cannot be created. [CITED: 02-CONTEXT.md] [CITED: https://docs.searxng.org/admin/settings/settings_outgoing.html]

**Primary recommendation:** Use Node 24+/TypeScript ESM with built-in `fetch`, official `openai` TypeScript SDK `responses.parse`, Zod-backed Structured Outputs, and small injectable modules under `src/search/`. [VERIFIED: package.json] [CITED: https://github.com/openai/openai-node] [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| MCP search tool validation and response | API / Backend | MCP client | The server owns tool schema validation and structured output; clients consume `structuredContent`. [VERIFIED: codebase grep] [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md] |
| Safe SearXNG query execution | API / Backend | SearXNG service | The MCP server must force request params; SearXNG executes metasearch. [CITED: 02-CONTEXT.md] [CITED: https://docs.searxng.org/dev/search_api.html] |
| Reranking | API / Backend | OpenAI API | The server owns candidate normalization and invariant checks; OpenAI returns schema-shaped ranking decisions. [CITED: 02-AI-SPEC.md] |
| Local privacy rotation | API / Backend | SearXNG/crawler-facing clients | The local runtime owns rotation state and passes it to outbound clients; SearXNG outgoing engine identity is configured separately in SearXNG settings. [CITED: 02-CONTEXT.md] [CITED: https://docs.searxng.org/admin/settings/settings_outgoing.html] |
| Docker service composition | Local Runtime / Storage | SearXNG service | Compose should add SearXNG and settings volume so JSON format and safe defaults are reproducible. [CITED: https://docs.searxng.org/admin/installation-docker] |

## Standard Stack

### Core

| Library / Runtime | Version | Purpose | Why Standard |
|-------------------|---------|---------|--------------|
| Node.js | `>=24`; local `v26.0.0` | Runtime with ESM and built-in `fetch`. | Existing project declares `>=24`; current environment satisfies it. [VERIFIED: package.json] [VERIFIED: local command] |
| TypeScript | `6.0.3` | Static typing and build. | Already installed and verified in `package.json`. [VERIFIED: npm registry] |
| `@modelcontextprotocol/sdk` | `1.29.0` | MCP server, tool registration, Streamable HTTP. | Existing dependency; MCP docs list TypeScript SDK as Tier 1. [VERIFIED: npm registry] [CITED: https://modelcontextprotocol.io/docs/sdk] |
| `zod` | `4.4.3` | Input schemas and rerank output schema. | Existing dependency; OpenAI docs recommend native Zod SDK support to avoid schema/type divergence. [VERIFIED: npm registry] [CITED: https://developers.openai.com/api/docs/guides/structured-outputs] |
| `openai` | `6.39.0` | OpenAI Responses API reranker. | Official SDK docs use package import `openai`; package passed slopcheck and npm verification. [VERIFIED: npm registry] [CITED: https://github.com/openai/openai-node] |
| SearXNG container | Official image from DockerHub/GHCR mirror | Local metasearch backend. | Official SearXNG docs recommend container compose instancing and official mirrored images. [CITED: https://docs.searxng.org/admin/installation-docker] |

### Supporting

| Library / Tool | Version | Purpose | When to Use |
|----------------|---------|---------|-------------|
| `node:test` | Built into Node | Unit/integration tests. | Existing suite uses it; no new test runner needed. [VERIFIED: codebase grep] |
| `tsx` | `4.22.3` | TypeScript test/dev execution. | Existing scripts use `tsx` for tests and smoke client. [VERIFIED: npm registry] [VERIFIED: package.json] |
| Docker Compose | Local `v2.21.0-desktop.1` | Run MCP server plus SearXNG locally. | Existing Phase 1 runtime uses Compose; SearXNG docs recommend Compose instancing. [VERIFIED: local command] [CITED: https://docs.searxng.org/admin/installation-docker] |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Direct OpenAI SDK | LangChain / LangGraph / Agents SDK | Phase 2 needs one bounded rerank call, not agent orchestration; extra frameworks add abstraction without required capability. [CITED: 02-AI-SPEC.md] |
| Structured Outputs | JSON mode | OpenAI docs state JSON mode does not enforce schema adherence; Structured Outputs should be used when possible. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs] |
| Built-in `fetch` | `axios` / custom HTTP wrapper | Existing Node runtime can use native `fetch`; no project need for an extra HTTP client in Phase 2. [VERIFIED: package.json] |
| Runtime deterministic fallback | Original-order fallback | Locked decision forbids silent fallback when OpenAI reranking is unavailable. [CITED: 02-CONTEXT.md] |
| Proxy/VPN/Tor rotation | External egress rotation | v1 is local-only; egress provider integrations are explicitly v2/out of scope. [CITED: REQUIREMENTS.md] |

**Installation:**

```bash
npm install openai@6.39.0
```

**Version verification:** `npm view openai version` returned `6.39.0`; `npm view @modelcontextprotocol/sdk version` returned `1.29.0`; `npm view zod version` returned `4.4.3`; `npm view typescript version` returned `6.0.3`. [VERIFIED: npm registry]

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `openai` | npm | Created 2020-07-09 | 22,135,877/week for 2026-05-20..2026-05-26 | `github.com/openai/openai-node` | OK | Approved for install. [VERIFIED: npm registry] [CITED: https://github.com/openai/openai-node] |
| `@modelcontextprotocol/sdk` | npm | Created 2024-11-11 | 36,036,922/week for 2026-05-20..2026-05-26 | `github.com/modelcontextprotocol/typescript-sdk` | OK | Already installed; keep. [VERIFIED: npm registry] [CITED: https://modelcontextprotocol.io/docs/sdk] |
| `zod` | npm | Created 2020-03-07 | 179,322,297/week for 2026-05-20..2026-05-26 | `github.com/colinhacks/zod` | OK | Already installed; keep. [VERIFIED: npm registry] |
| `nock` | npm | Created 2011-09-22 | 5,952,319/week for 2026-05-20..2026-05-26 | `github.com/nock/nock` | OK | Optional only; not required if planner uses dependency injection and local fake clients. [VERIFIED: npm registry] |

**Packages removed due to slopcheck [SLOP] verdict:** none. [VERIFIED: slopcheck]
**Packages flagged as suspicious [SUS]:** none. [VERIFIED: slopcheck]

Note: `slopcheck install ... --json` was unsupported by the installed CLI, so `slopcheck scan --pkg npm <package> --json` was used to avoid installing research-time packages while still getting JSON verdicts. [VERIFIED: local command]

## Architecture Patterns

### System Architecture Diagram

```text
MCP client
  |
  | call search({ query, n? }) + optional progressToken
  v
MCP search tool (API / Backend)
  |
  | Zod validates query and n; n default/max enforced
  v
Progress helper
  |
  | if progressToken exists: emit SEARCH_START
  v
PrivacyRotationState
  |
  | current hourly generation: cookie jar, session ID, UA profile, cache namespace, delay profile
  v
SearXNG client
  |
  | GET/POST /search?q=...&format=json&safesearch=2
  v
Raw candidate normalizer
  |
  | candidateId, title, url, snippet, engine/source metadata
  v
OpenAI reranker
  |
  | responses.parse + Zod Structured Outputs
  v
Ranking invariant validator
  |
  | reject unknown IDs, duplicate ranks, selected/rejected overlap, malformed output
  +--> failure path: clear ranking/search/config error; no deterministic fallback
  |
  v
Search response
  |
  | ranked results + full selected/rejected metadata + crawlCandidates for future Phase 3
  v
MCP structuredContent + text JSON
```

### Recommended Project Structure

```text
src/
|-- config.ts                  # Extend existing env parsing and hard caps.
|-- mcp/
|   `-- tools/
|       `-- search.ts          # Keep MCP registration; delegate real pipeline.
|-- search/
|   |-- pipeline.ts            # Orchestrates validate -> search -> rerank -> response.
|   |-- searxng-client.ts      # SearXNG HTTP and JSON normalization.
|   |-- reranker.ts            # OpenAI client wrapper and invariant checks.
|   |-- rerank-schema.ts       # Zod Structured Outputs schema.
|   |-- privacy-rotation.ts    # One-hour local rotation state.
|   `-- types.ts               # Candidate/result/ranking metadata contracts.
`-- prompts/
    `-- rerank.ts              # Developer instructions for reranking.
test/
|-- search-tool.test.ts
|-- searxng-client.test.ts
|-- reranker.test.ts
`-- privacy-rotation.test.ts
```

This structure follows the existing MCP registration boundary while moving external-service details out of `src/mcp/tools/search.ts`. [VERIFIED: codebase grep]

### Pattern 1: SearXNG Client with Forced Parameters

**What:** Create a small client that accepts query/options but constructs its own request params, always setting `format=json` and `safesearch=2`. [CITED: https://docs.searxng.org/dev/search_api.html] [CITED: https://docs.searxng.org/admin/settings/settings_search.html]

**When to use:** Every Phase 2 search path. [CITED: 02-CONTEXT.md]

**Example:**

```typescript
// Source: https://docs.searxng.org/dev/search_api.html
export async function searchSearxng(input: {
  baseUrl: string;
  query: string;
  timeoutMs: number;
  userAgent: string;
}): Promise<SearxngResult[]> {
  const url = new URL("/search", input.baseUrl);
  url.searchParams.set("q", input.query);
  url.searchParams.set("format", "json");
  url.searchParams.set("safesearch", "2");

  const signal = AbortSignal.timeout(input.timeoutMs);
  const response = await fetch(url, {
    headers: { "User-Agent": input.userAgent },
    signal
  });

  if (!response.ok) {
    throw new Error(`SearXNG search failed with HTTP ${response.status}`);
  }

  return parseSearxngResults(await response.json());
}
```

### Pattern 2: OpenAI Structured Rerank

**What:** Use `responses.parse` with `zodTextFormat` and a root object schema for `selected` and `rejected`. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs] [CITED: https://github.com/openai/openai-node]

**When to use:** One model call after SearXNG normalization and before candidate selection. [CITED: 02-AI-SPEC.md]

**Example:**

```typescript
// Source: https://developers.openai.com/api/docs/guides/structured-outputs
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";

const RerankDecision = z.object({
  selected: z.array(
    z.object({
      candidateId: z.string(),
      rank: z.number().int().min(1),
      score: z.number().min(0).max(1),
      reason: z.string(),
      evidence: z.array(z.string())
    })
  ),
  rejected: z.array(
    z.object({
      candidateId: z.string(),
      reasonCode: z.enum(["duplicate", "irrelevant", "unsafe", "low_information", "search_artifact"]),
      reason: z.string()
    })
  )
});

export async function rerankCandidates(client: OpenAI, input: RerankInput) {
  const response = await client.responses.parse({
    model: input.model,
    instructions: rerankInstructions,
    input: JSON.stringify({ query: input.query, candidates: input.candidates }),
    text: { format: zodTextFormat(RerankDecision, "rerank_decision") },
    max_output_tokens: input.maxOutputTokens
  });

  return validateRankingInvariants(response.output_parsed, input.candidates);
}
```

### Pattern 3: Hourly Local Privacy State

**What:** Derive current rotation bucket from the wall clock, create state once per bucket, and expose a method that fails if state cannot be created. [CITED: 02-CONTEXT.md]

**When to use:** Before outbound SearXNG and future crawler calls. [CITED: 02-CONTEXT.md]

**Example:**

```typescript
// Source: 02-CONTEXT.md D-07 through D-09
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

### Anti-Patterns to Avoid

- **Configurable safe-search downgrade:** Do not let `WEBSEARCH_SEARXNG_SAFESEARCH`, client input, or test helpers send anything other than `2` in runtime search requests. [CITED: 02-CONTEXT.md]
- **OpenAI fallback ranking:** Do not reuse the Phase 1 deterministic builder after real search is enabled; test doubles are allowed only inside tests. [CITED: 02-CONTEXT.md]
- **Accepting model output by shape only:** Validate candidate IDs, contiguous ranks, no duplicate selected IDs, and no selected/rejected overlap after Structured Outputs parsing. [CITED: 02-AI-SPEC.md]
- **Per-request egress/proxy rotation:** v1 is local rotation only; external proxy, VPN, and Tor orchestration are out of scope. [CITED: REQUIREMENTS.md]
- **Putting SearXNG/OpenAI code inside the MCP handler:** Keep handler thin and inject clients so tests can cover search/rerank failures without network calls. [VERIFIED: codebase grep]

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| MCP server and progress protocol | Custom JSON-RPC/MCP implementation | `@modelcontextprotocol/sdk` | Existing server already uses the official SDK; docs cover tools and progress notifications. [VERIFIED: codebase grep] [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md] |
| Search backend | Direct scraping of search engines | SearXNG Search API | SearXNG is a locked project backend and provides `/search` with JSON format. [CITED: AGENTS.md] [CITED: https://docs.searxng.org/dev/search_api.html] |
| Structured model parsing | `JSON.parse` on freeform text | OpenAI Structured Outputs with Zod | OpenAI docs state Structured Outputs enforce schema adherence while JSON mode does not. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs] |
| Input/config validation | Ad hoc string checks | Existing Zod + config parser pattern | Current code centralizes env parsing and request validation. [VERIFIED: codebase grep] |
| Ranking fallback | Original order or deterministic scoring | Clear failure | Locked decision requires clear failure on missing/failed reranker. [CITED: 02-CONTEXT.md] |
| Privacy rotation as evasion | Proxy/VPN/Tor/captcha bypass | Local state rotation only | v1 privacy boundary forbids evasion/proxy framing. [CITED: REQUIREMENTS.md] |

**Key insight:** The complexity is in preserving contracts across service boundaries, not in implementing algorithms; use SearXNG for search, OpenAI/Zod for ranking shape, and local state objects for rotation. [CITED: 02-CONTEXT.md] [CITED: 02-AI-SPEC.md]

## Common Pitfalls

### Pitfall 1: SearXNG JSON Format Not Enabled

**What goes wrong:** The server sends `format=json`, but SearXNG returns `403 Forbidden`. [CITED: https://docs.searxng.org/dev/search_api.html]
**Why it happens:** SearXNG only allows formats enabled under `search.formats` in `settings.yml`, and the documented default example lists only `html`. [CITED: https://docs.searxng.org/admin/settings/settings_search.html]
**How to avoid:** Add SearXNG settings in Compose with `search.formats` including `json`; smoke-test `/search?q=test&format=json&safesearch=2`. [CITED: https://docs.searxng.org/admin/settings/settings_search.html]
**Warning signs:** HTTP 403 from SearXNG search despite valid query. [CITED: https://docs.searxng.org/dev/search_api.html]

### Pitfall 2: Safe Search Becomes a Preference Instead of a Policy

**What goes wrong:** An env var, request override, or future refactor sends `safesearch=0` or `1`. [CITED: 02-CONTEXT.md]
**Why it happens:** SearXNG supports multiple safesearch levels, but Phase 2 only permits strict mode. [CITED: https://docs.searxng.org/admin/settings/settings_search.html] [CITED: 02-CONTEXT.md]
**How to avoid:** Hard-code request param `safesearch=2` in the client boundary and test by inspecting constructed URL/request. [CITED: 02-CONTEXT.md]
**Warning signs:** Test fixtures assert config value instead of actual request param. [ASSUMED]

### Pitfall 3: Structured Outputs Schema Uses Unsupported Shape

**What goes wrong:** OpenAI rejects the schema or the SDK cannot parse output. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]
**Why it happens:** Structured Outputs require a root object, and all fields must be required; top-level Zod discriminated unions can create invalid root `anyOf`. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]
**How to avoid:** Use one root object with required `selected` and `rejected` arrays; model optional values as nullable fields only if needed. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]
**Warning signs:** Schema-related API errors before model generation. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]

### Pitfall 4: OpenAI Timeout Budget Is Larger Than Local Request Budget

**What goes wrong:** A local MCP call hangs longer than expected because SDK default timeout/retry behavior exceeds project budgets. [CITED: https://github.com/openai/openai-node]
**Why it happens:** OpenAI Node SDK defaults to a 10-minute timeout and retries some failures twice unless configured. [CITED: https://github.com/openai/openai-node]
**How to avoid:** Configure SDK `timeout` from `WEBSEARCH_OPENAI_TIMEOUT_MS`; set retry policy intentionally and surface timeout class in errors. [CITED: https://github.com/openai/openai-node]
**Warning signs:** User-visible request duration exceeds `WEBSEARCH_REQUEST_TIMEOUT_MS`. [CITED: .env.example]

### Pitfall 5: Model Output References Unknown Candidates

**What goes wrong:** The reranker selects a candidate ID that was not present or selects the same ID twice. [CITED: 02-AI-SPEC.md]
**Why it happens:** Schema validity does not prove semantic invariants over the input set. [CITED: 02-AI-SPEC.md]
**How to avoid:** Validate IDs, rank contiguity, selected/rejected disjointness, and selected count before returning results. [CITED: 02-AI-SPEC.md]
**Warning signs:** Missing URL/title when building final results from rank metadata. [ASSUMED]

### Pitfall 6: Privacy Rotation Is Over-Promised

**What goes wrong:** The implementation implies upstream egress rotation, proxying, CAPTCHA bypass, or access-control evasion. [CITED: REQUIREMENTS.md]
**Why it happens:** SearXNG itself has outgoing engine settings for proxies/source IPs, but v1 only permits local privacy rotation. [CITED: https://docs.searxng.org/admin/settings/settings_outgoing.html] [CITED: REQUIREMENTS.md]
**How to avoid:** Name fields as local generation/session/cache/user-agent/timing state; document that egress providers remain v2/out of scope. [CITED: REQUIREMENTS.md]
**Warning signs:** Terms like proxy, Tor, VPN, evade, bypass, or CAPTCHA-solving in Phase 2 code/docs. [CITED: REQUIREMENTS.md]

## Code Examples

Verified patterns from official sources and local code:

### MCP Tool Result with Structured Content

```typescript
// Source: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md
return {
  content: [{ type: "text", text: JSON.stringify(response) }],
  structuredContent: response
};
```

### Progress Emission Guard

```typescript
// Source: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md
const progressToken = extra._meta?.progressToken;
if (progressToken !== undefined) {
  await extra.sendNotification({
    method: "notifications/progress",
    params: {
      progressToken,
      progress: 1,
      total: 1,
      message: "SEARCH_START",
      _meta: { stage: "SEARCH_START" }
    }
  });
}
```

### Post-Parse Ranking Invariants

```typescript
// Source: 02-AI-SPEC.md
export function validateRankingInvariants(
  decision: RerankDecision,
  candidates: SearchCandidate[]
): RerankDecision {
  const ids = new Set(candidates.map((candidate) => candidate.candidateId));
  const selectedIds = new Set<string>();
  const rejectedIds = new Set<string>();

  for (const item of decision.selected) {
    if (!ids.has(item.candidateId)) throw new Error(`Unknown selected candidate ${item.candidateId}`);
    if (selectedIds.has(item.candidateId)) throw new Error(`Duplicate selected candidate ${item.candidateId}`);
    selectedIds.add(item.candidateId);
  }

  for (const item of decision.rejected) {
    if (!ids.has(item.candidateId)) throw new Error(`Unknown rejected candidate ${item.candidateId}`);
    if (selectedIds.has(item.candidateId)) throw new Error(`Candidate ${item.candidateId} selected and rejected`);
    rejectedIds.add(item.candidateId);
  }

  return decision;
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Plain JSON mode for LLM outputs | Structured Outputs with JSON Schema / Zod helpers | OpenAI docs current as of 2026-05-27 | Planner should avoid prompt-only JSON parsing. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs] |
| Chat Completions as default OpenAI text API | Responses API as primary OpenAI model API | OpenAI Node SDK README current as of 2026-05-27 | Use `client.responses.parse`, not a new Chat Completions wrapper. [CITED: https://github.com/openai/openai-node] |
| Deterministic Phase 1 search stub | Real SearXNG + OpenAI rerank | Phase 2 roadmap | Replace `buildSearchResponse` runtime path; keep tests for validation/progress patterns. [VERIFIED: codebase grep] |
| Unstructured progress text | MCP progress notifications with optional token | Existing Phase 1 + MCP docs | Preserve `SEARCH_START`; broader progress lifecycle remains Phase 4. [VERIFIED: codebase grep] [CITED: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md] |

**Deprecated/outdated:**
- Phase 1 deterministic result generation is no longer acceptable for runtime search once Phase 2 starts; it may remain only in tests or removed. [CITED: 02-CONTEXT.md]
- JSON mode is weaker than Structured Outputs for this rerank schema because JSON mode does not guarantee schema adherence. [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]
- Public-instance SearXNG assumptions are not enough; local Compose must enable JSON format and hard safe-search behavior. [CITED: https://docs.searxng.org/dev/search_api.html] [CITED: https://docs.searxng.org/admin/settings/settings_search.html]

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Test fixtures should inspect actual request params rather than config values alone. | Common Pitfalls | Low; planner may choose a different but equivalent test assertion style. |
| A2 | Missing URL/title while assembling final results is a likely warning sign of invalid model candidate IDs. | Common Pitfalls | Low; exact failure surface depends on implementation shape. |

## Open Questions

1. **Exact reranker model ID**
   - What we know: Requirement says GPT-5.4 mini-class model IDs are configurable, and AI-SPEC says require `WEBSEARCH_OPENAI_RERANK_MODEL`. [CITED: AGENTS.md] [CITED: 02-AI-SPEC.md]
   - What's unclear: The exact deployed model ID cannot be verified without project OpenAI account/model access. [ASSUMED]
   - **RESOLVED:** Planner requires `WEBSEARCH_OPENAI_RERANK_MODEL` and forbids hard-coded model IDs; execution will not need account-level model discovery to proceed. [CITED: 02-AI-SPEC.md]

2. **How much selected/rejected metadata to return by default**
   - What we know: User locked full selected/rejected metadata for debugging. [CITED: 02-CONTEXT.md]
   - What's unclear: Whether debug metadata is always returned or later gated by a debug flag. [CITED: 02-CONTEXT.md]
   - **RESOLVED:** Phase 2 returns selected and rejected metadata always in `meta.reranking` because D-03 requires full debugging metadata. [CITED: 02-CONTEXT.md]

3. **SearXNG settings file location in this repo**
   - What we know: Current repo has no SearXNG service or settings file; SearXNG docs expose `/etc/searxng` as a configuration volume. [VERIFIED: codebase grep] [CITED: https://docs.searxng.org/admin/installation-docker]
   - What's unclear: Whether the planner should place settings under `searxng/settings.yml`, `config/searxng/settings.yml`, or another path. [ASSUMED]
   - **RESOLVED:** Planner uses repo-owned `searxng/settings.yml` mounted through Docker Compose, matching the Phase 2 plan file ownership and Docker conventions. [CITED: https://docs.searxng.org/admin/installation-docker]

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Node.js | TypeScript MCP runtime | yes | `v26.0.0` | Project requires `>=24`; no fallback needed. [VERIFIED: local command] [VERIFIED: package.json] |
| npm | Package install/scripts | yes | `11.12.1` | none. [VERIFIED: local command] |
| Docker | Local SearXNG/MCP Compose stack | yes | `29.5.2` | none. [VERIFIED: local command] |
| Docker Compose | Local service orchestration | yes | `v2.21.0-desktop.1` | none. [VERIFIED: local command] |
| `ctx7` | Preferred docs lookup | no | - | Used official docs via web search/open. [VERIFIED: local command] |
| `slopcheck` | Package legitimacy gate | yes | CLI present; `install --json` unsupported | Used `scan --pkg npm ... --json`. [VERIFIED: local command] |
| SearXNG service | Runtime search backend | no current service in `docker-compose.yml` | - | Planner must add service/settings. [VERIFIED: codebase grep] |
| OpenAI API key | Runtime reranking | not probed | - | No runtime fallback; planner must require env var. [CITED: 02-CONTEXT.md] |

**Missing dependencies with no fallback:**
- SearXNG service/config is not yet in Compose; Phase 2 must add it. [VERIFIED: codebase grep]
- Runtime OpenAI credentials/model env cannot be replaced by deterministic fallback. [CITED: 02-CONTEXT.md]

**Missing dependencies with fallback:**
- `ctx7` is unavailable; official documentation was fetched directly. [VERIFIED: local command]

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | no | No user auth is introduced in Phase 2; OpenAI API key stays in environment config. [VERIFIED: codebase grep] |
| V3 Session Management | yes | Local privacy rotation session/cookie state must stay server-side and hourly; do not expose cookies/secrets in MCP output. [CITED: 02-CONTEXT.md] |
| V4 Access Control | yes | Preserve existing local Host/Origin validation for `/mcp`; do not add remote-public behavior. [VERIFIED: codebase grep] |
| V5 Input Validation | yes | Use Zod for MCP input, env parsing for config, and post-parse ranking invariant validation. [VERIFIED: codebase grep] [CITED: 02-AI-SPEC.md] |
| V6 Cryptography | limited | Use Node `crypto.randomUUID()` or equivalent CSPRNG for local session IDs; do not implement custom randomness. [ASSUMED] |
| V10 Server-Side Request Forgery | yes | SearXNG base URL must come from trusted env config and should not be user-supplied per request. [CITED: .env.example] |
| V11 Business Logic | yes | Enforce safe-search, result caps, candidate caps, and no fallback ranking as server-side policy. [CITED: 02-CONTEXT.md] |

### Known Threat Patterns for TypeScript MCP + Search Pipeline

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Safe-search downgrade | Tampering | Force `safesearch=2` at SearXNG client boundary and test constructed requests. [CITED: 02-CONTEXT.md] |
| Prompt injection through query/snippets | Tampering | Keep rerank policy in `instructions`; send query/candidates as data; instruct model to rank only provided IDs. [CITED: 02-AI-SPEC.md] |
| Candidate ID hallucination | Tampering | Validate model IDs against normalized candidate map after parse. [CITED: 02-AI-SPEC.md] |
| Secret disclosure in logs | Information Disclosure | Do not log raw OpenAI payloads, API keys, full snippets, or cookies by default; OpenAI SDK warns debug logging may include sensitive body data. [CITED: https://github.com/openai/openai-node] |
| SSRF via configured backend URL | Spoofing / Tampering | Keep SearXNG URL in trusted config, not tool input; validate URL protocol/hostname during config load. [CITED: .env.example] |
| Rate-limit abuse | Denial of Service | Enforce result/candidate caps, OpenAI timeout, search timeout, and local request timing controls. [CITED: AGENTS.md] [CITED: https://docs.searxng.org/admin/searx.limiter] |
| Evasion/proxy misuse | Elevation of Privilege | Do not implement proxy/VPN/Tor rotation or CAPTCHA/paywall bypass in v1. [CITED: REQUIREMENTS.md] |

## Sources

### Primary (HIGH confidence)

- https://docs.searxng.org/dev/search_api.html - SearXNG `/search`, `format=json`, request methods, safesearch parameter. [CITED]
- https://docs.searxng.org/admin/settings/settings_search.html - SearXNG `safe_search` values and enabled result formats. [CITED]
- https://docs.searxng.org/admin/installation-docker - SearXNG official container/Compose guidance and volumes. [CITED]
- https://docs.searxng.org/admin/settings/settings_outgoing.html - SearXNG outgoing timeout, user agent suffix, proxy/source IP settings. [CITED]
- https://docs.searxng.org/admin/searx.limiter - SearXNG limiter and bot/rate-limit rationale. [CITED]
- https://developers.openai.com/api/docs/guides/structured-outputs - Structured Outputs, Zod helper guidance, schema constraints. [CITED]
- https://platform.openai.com/docs/api-reference/responses/object?lang=node.js - Responses API object and fields. [CITED]
- https://github.com/openai/openai-node - Official OpenAI TypeScript SDK usage, Responses API, retries, timeouts, request IDs, logging. [CITED]
- https://modelcontextprotocol.io/docs/sdk - MCP official SDK tiers. [CITED]
- https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md - MCP TypeScript server, tools, progress notifications. [CITED]
- https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/client.md - MCP structuredContent and client progress handling. [CITED]
- Local files: `AGENTS.md`, `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md`, `.planning/STATE.md`, `02-CONTEXT.md`, `02-AI-SPEC.md`, `package.json`, `src/config.ts`, `src/mcp/tools/search.ts`, `src/mcp/progress.ts`, `docker-compose.yml`, `.env.example`. [VERIFIED: codebase grep]
- npm registry queries for `openai`, `@modelcontextprotocol/sdk`, `zod`, `typescript`, `tsx`, `nock`; npm downloads API for weekly downloads. [VERIFIED: npm registry]
- `slopcheck scan --pkg npm ... --json` for package legitimacy verdicts. [VERIFIED: slopcheck]

### Secondary (MEDIUM confidence)

- None used for recommendations. [VERIFIED: source review]

### Tertiary (LOW confidence)

- None used for recommendations. [VERIFIED: source review]

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Existing stack verified locally; new `openai` package verified by official docs, npm registry, and slopcheck. [VERIFIED: npm registry] [CITED: https://github.com/openai/openai-node]
- Architecture: HIGH - Existing MCP boundaries are simple and verified; SearXNG/OpenAI integration points are constrained by user decisions and official docs. [VERIFIED: codebase grep] [CITED: 02-CONTEXT.md]
- Pitfalls: HIGH - Main pitfalls are directly documented by SearXNG, OpenAI, MCP docs, and locked phase decisions. [CITED: https://docs.searxng.org/dev/search_api.html] [CITED: https://developers.openai.com/api/docs/guides/structured-outputs]
- Privacy rotation: MEDIUM - One-hour local rotation is locked, but exact state fields are project-specific because upstream docs describe SearXNG settings rather than this service's local rotation abstraction. [CITED: 02-CONTEXT.md] [CITED: https://docs.searxng.org/admin/settings/settings_outgoing.html]

**Research date:** 2026-05-27
**Valid until:** 2026-06-26 for stack/package versions; re-check OpenAI/SearXNG docs before planning if delayed more than 30 days.
