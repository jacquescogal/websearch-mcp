# Walking Skeleton — Websearch MCP

**Phase:** 1
**Generated:** 2026-05-27

## Capability Proven End-to-End

A local developer can start the Dockerized MCP service, check `/healthz`, connect to `/mcp` over Streamable HTTP, call deterministic `search`, and observe `SEARCH_START` progress.

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Runtime | Node.js 24 LTS + TypeScript | Matches the research recommendation for a local MCP server and gives strong typing for tool contracts. |
| MCP SDK | `@modelcontextprotocol/sdk@1.29.0` | Stable SDK package selected by research; SDK v2 split packages are not used in Phase 1. |
| HTTP framework | Express | Official MCP SDK examples support Express around Streamable HTTP and it keeps `/healthz` separate from `/mcp`. |
| Validation | Zod | Centralizes `query` and `n` validation for MCP tool input. |
| Test runner | Node built-in `node:test` | Avoids additional test framework dependencies and follows the Phase 1 package audit. |
| Dev script runner | `tsx` | Runs TypeScript tests and the SDK smoke client without requiring a prebuild during development. |
| MCP transport | Streamable HTTP at `/mcp` only | Implements D-01 and D-04; no stdio wrapper or legacy SSE endpoint is part of the skeleton. |
| Health route | HTTP `GET /healthz` | Provides D-05 connectability proof outside the MCP protocol. |
| Docker runtime | Dockerfile + Docker Compose service `mcp-server` | Satisfies the local repeatable runtime requirement and allows both host and Compose-service access. |
| Host exposure | Compose publishes `${WEBSEARCH_BIND_HOST:-127.0.0.1}:${WEBSEARCH_MCP_PORT:-3000}:3000`; container listens on `0.0.0.0` | Satisfies D-03 while reducing accidental LAN exposure. |
| Data layer | Not applicable in Phase 1 | The product path is a headless MCP service with deterministic in-process stub output; no database is required to prove runtime/connectability. |
| Browser UI | Not applicable in Phase 1 | The product is an MCP server, not a browser search UI. Verification is through health curl and SDK smoke client. |
| Auth | Not applicable in Phase 1 | Localhost binding plus Host/Origin validation are the Phase 1 controls; authentication is not required for the local skeleton. |

## Stack Touched in Phase 1

- [x] Project scaffold — package manifest, lockfile, TypeScript config, build, test runner, smoke script.
- [x] Routing — `GET /healthz` and Streamable HTTP `/mcp`.
- [x] MCP interaction — initialize/connect, tools/list, tools/call `search`.
- [x] Validation — `query`, default `n=5`, max `n=20`, reject above max.
- [x] Progress — `SEARCH_START` notification when the client supplies a progress token.
- [x] Deployment/runtime — documented Docker Compose local run command.
- [ ] Database — not applicable for Phase 1 because no persistence is required.
- [ ] Browser UI — not applicable for Phase 1 because clients consume MCP, not a bundled web UI.
- [ ] Auth — not applicable for Phase 1 local runtime.

## Out of Scope (Deferred to Later Slices)

- Real SearXNG search calls.
- crawl4ai page crawling.
- OpenAI reranking and noise reduction calls.
- Full progress lifecycle beyond `SEARCH_START`.
- MCP resources for progress documentation and prompt templates.
- Privacy rotation behavior.
- Database persistence.
- Browser search UI.
- Authentication.
- Stdio transport, stdio wrapper, stdio bridge documentation, and legacy SSE endpoint.

## Subsequent Slice Plan

Each later phase adds one vertical service slice on top of this skeleton without renegotiating the Phase 1 transport/runtime decisions:

- Phase 2: Safe SearXNG search, reranking, and local privacy rotation.
- Phase 3: crawl4ai crawling, noise reduction, and final result assembly.
- Phase 4: Full MCP contract resources, progress documentation, observability, errors, and verification coverage.
