# Phase 1: MCP Runtime Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-27
**Phase:** 1-MCP Runtime Foundation
**Areas discussed:** MCP connection shape

---

## MCP Connection Shape

### Area Selection

| Option | Description | Selected |
|--------|-------------|----------|
| MCP connection shape | Decide whether Phase 1 should be Codex-first only, generic MCP-client friendly from the start, or expose both stdio and local HTTP/SSE-style hooks. | ✓ |
| Docker stack boundary | Decide whether Docker Compose should start only the MCP server in Phase 1, include SearXNG as an unused/health-checked dependency, or include placeholder service wiring for later phases. | |
| Stub search contract | Decide how realistic the stubbed search response should be: tiny smoke-test payload, final-schema-shaped placeholder, or fixture-driven examples. | |
| Progress token baseline | Decide whether Phase 1 only emits `SEARCH_START`, or also establishes the initial enum/resource shape for later progress tokens. | |
| Local developer docs | Decide how much first-pass documentation Phase 1 should include for setup, env vars, Docker commands, and verification. | |

**User's choice:** MCP connection shape.
**Notes:** The user clarified that Codex is the coding assistant being used to build the project, not the target product client. The service should be a generic containerized MCP websearch service for local development and other projects.

### Primary Transport

| Option | Description | Selected |
|--------|-------------|----------|
| Streamable HTTP primary | Best fit for a Docker-launched local service reused by multiple projects; leaves room for SSE-style progress surfaces. | ✓ |
| stdio primary | Simplest local MCP-client integration, but less natural for a long-running Docker service shared by multiple local projects. | |
| Dual transport from Phase 1 | Support both Streamable HTTP and stdio immediately; highest compatibility, but expands the foundation phase. | |

**User's choice:** Streamable HTTP primary.
**Notes:** Chosen after correction that the target is generic local project usage rather than Codex-only usage.

### Docker Exposure

| Option | Description | Selected |
|--------|-------------|----------|
| Host localhost + Compose service name | Bind the MCP HTTP endpoint to `127.0.0.1` for host tools, while also making it reachable as a Docker Compose service for other local containers. | ✓ |
| Docker network only | Only expose it to other containers; host tools need to join the Compose network or use extra wiring. | |
| Configurable bind address | Default safe, but allow custom bind address and port for LAN or multi-machine development setups. | |

**User's choice:** Host localhost + Compose service name.
**Notes:** Supports both local host development and other local Dockerized projects.

### stdio Support

| Option | Description | Selected |
|--------|-------------|----------|
| HTTP-only in Phase 1 | Keep the foundation focused. Projects connect to the Streamable HTTP endpoint directly. | ✓ |
| Document external bridge only | Do not implement stdio, but document how a client could use an external bridge if it only supports stdio. | |
| Ship a small stdio wrapper | Include a wrapper that launches or connects to the HTTP service through stdio. | |

**User's choice:** HTTP-only in Phase 1.
**Notes:** No stdio wrapper or bridge documentation in the foundation phase.

### Connectability Proof

| Option | Description | Selected |
|--------|-------------|----------|
| Health + MCP initialize smoke test | Provide a health endpoint plus a scripted MCP initialize/tools-list call against the Streamable HTTP endpoint. | ✓ |
| MCP-only smoke test | No separate health endpoint; verify only through MCP initialize/tools-list/search stub. | |
| Manual config example only | Provide project config snippets and rely on manual client testing. | |

**User's choice:** Health + MCP initialize smoke test.
**Notes:** The phase should prove both process health and MCP protocol connectivity.

## the agent's Discretion

- Server implementation language, MCP framework, validation library, test runner, health endpoint path, default local port, and Docker image structure are left to planning.

## Deferred Ideas

- stdio transport, wrapper, or bridge documentation.
- Real search, crawling, ranking, privacy rotation, and final result shaping.
