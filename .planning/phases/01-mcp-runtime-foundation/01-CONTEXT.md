# Phase 1: MCP Runtime Foundation - Context

**Gathered:** 2026-05-27
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase delivers a runnable foundation for a generic containerized MCP websearch service. A local developer can start the Docker stack, connect to the MCP server over Streamable HTTP, call a deterministic stub search tool, and verify that the server emits the first progress token.

Codex is the coding assistant used to build the project, not the product's target client. The service must be useful to other local projects and locally containerized development environments.

</domain>

<decisions>
## Implementation Decisions

### MCP Connection Shape

- **D-01:** Phase 1 should make Streamable HTTP the primary MCP transport. This matches the containerized service model and makes the server reusable by local projects and local containers.
- **D-02:** Do not make Codex-specific assumptions in the server contract, docs, or naming. Codex setup examples may be useful later, but the product is a generic MCP websearch service.
- **D-03:** The Dockerized service should bind the MCP HTTP endpoint to `127.0.0.1` for host tools while also being reachable by Docker Compose service name for other local containers.
- **D-04:** Phase 1 should be HTTP-only. Do not implement a stdio transport, stdio wrapper, or stdio bridge documentation in this phase.
- **D-05:** Phase 1 connectability should be proven with both a health endpoint and a scripted MCP initialize/tools-list smoke test against the Streamable HTTP endpoint.

### the agent's Discretion

The agent may choose the server implementation language, MCP framework, validation library, test runner, health endpoint path, default local port, and Docker image structure during planning, as long as the choices support the locked decisions above and preserve the project constraints in `.planning/PROJECT.md`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Scope

- `.planning/PROJECT.md` — Product framing, core value, constraints, privacy boundary, and initial pipeline intent.
- `.planning/REQUIREMENTS.md` — v1 requirements and Phase 1 requirement traceability.
- `.planning/ROADMAP.md` — Phase 1 goal, success criteria, and phase boundary.
- `.planning/STATE.md` — Current phase and workflow status.
- `AGENTS.md` — Project guidance generated from GSD context.

### External Protocol Reference

- `https://modelcontextprotocol.io/specification/2025-06-18/basic/transports` — MCP transport reference used during discussion; Streamable HTTP is the selected Phase 1 transport and stdio is intentionally out of scope for this phase.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- None yet. The repository currently contains planning artifacts and `AGENTS.md`, but no application source code.

### Established Patterns

- No implementation patterns exist yet. Planning should establish a small, testable project structure suitable for a Dockerized MCP service.

### Integration Points

- Docker Compose is the local integration point for host tools and other local project containers.
- The MCP Streamable HTTP endpoint is the client integration point.
- A health endpoint and scripted MCP smoke test are required verification points.

</code_context>

<specifics>
## Specific Ideas

- Treat this as a reusable local infrastructure service that other projects can call, not as a Codex-only extension.
- Keep Phase 1 focused on connection, runtime, and verification. Real SearXNG search, reranking, crawl4ai, and the full progress lifecycle remain later phases.

</specifics>

<deferred>
## Deferred Ideas

- stdio transport, wrapper, or bridge documentation — deferred unless a later phase needs compatibility with stdio-only MCP clients.
- Real search, crawling, ranking, privacy rotation, and final result shaping — already assigned to later roadmap phases.

</deferred>

---

*Phase: 1-MCP Runtime Foundation*
*Context gathered: 2026-05-27*
