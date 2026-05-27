# Websearch MCP

## What This Is

Websearch MCP is a local-first MCP server that gives Codex and other local projects web search and website scraping capabilities through a Docker-launchable development stack. It uses SearXNG for search, crawl4ai for page scraping, and an OpenAI-powered relevance layer to rank and clean results before returning them to MCP clients.

The server is not a proxy. It provides privacy-conscious local rotation of search and crawl identifiers so results are less polluted by preference signals and the system behaves more predictably during local development.

## Core Value

Return the most relevant, low-noise web evidence to MCP clients with transparent progress updates and reproducible local operation.

## Requirements

### Validated

- [x] Phase 1 validated a Docker-launched Streamable HTTP MCP runtime with `/healthz`, `/mcp`, a deterministic `search` tool, `SEARCH_START` progress, clean-checkout smoke verification, and no external service dependency.
- [x] Phase 1 validated the v1 result-count contract for the local stub path: default `n=5`, configurable `WEBSEARCH_MAX_RESULTS`, and hard cap of 20.
- [x] Phase 1 validated local runtime documentation for host clients and Compose-network clients without Codex-specific server assumptions.
- [x] Phase 2 validated SearXNG-backed web search with hard-forced `safesearch=2`, JSON output, default `n=5`, and v1 cap `n=20`.
- [x] Phase 2 validated OpenAI structured reranking before crawl candidate selection, including selected/rejected metadata and no original-order fallback.
- [x] Phase 2 validated local hourly privacy rotation for session, cookie, user-agent, cache, timing, and rate-limit state within the Docker development stack.

### Active

- [ ] Provide an MCP server that exposes web search and webpage scraping capabilities to Codex and other local MCP clients.
- [ ] Run locally through Docker so the server, SearXNG, crawl4ai dependencies, and development services are easy to start and reuse across projects.
- [x] Use SearXNG for web search with `safesearch=2` enforced by default.
- [ ] Use crawl4ai to fetch and scrape the selected result pages after ranking.
- [x] Default search result count to `n=5`, allow clients to configure `n`, and cap requests at a configurable maximum of 20 for v1.
- [x] Rank raw search results before scraping so crawl4ai only processes the most promising candidates.
- [ ] Use OpenAI GPT-5.4 mini-class models for reranking and noise-removal decisions, with model identifiers kept configurable.
- [ ] Remove noisy, low-value, duplicate, irrelevant, unsafe, or search-result-artifact content before returning final results.
- [ ] Send progress tokens to MCP clients throughout the request lifecycle so clients can surface Server-Sent Events or other UI progress indicators.
- [ ] Expose a resource that documents every progress enum, its meaning, and its expected ordering.
- [ ] Provide prompt template resources or endpoints where useful for search, reranking, scraping, and noise reduction.
- [x] Support privacy rotation for v1 through local rotation of SearXNG and crawler session identifiers, cookies, user agents, cache state, request timing, and optional container network identity controls.
- [x] Keep privacy rotation respectful of rate limits, robots directives where applicable, service terms, and operational safety.
- [ ] Design the pipeline for performance through bounded concurrency, timeouts, caching where appropriate, streaming progress, and clear limits on expensive model or crawl work.

### Out of Scope

- Acting as a general-purpose proxy - the server is an MCP web search and scraping service, not a tunneling or forwarding proxy.
- Built-in third-party proxy, VPN, or Tor orchestration for v1 - v1 focuses on local privacy rotation and may define future hooks for external egress providers.
- Circumventing access controls, paywalls, CAPTCHAs, or explicit site restrictions - the system should fail clearly rather than bypass protected resources.
- Unlimited scraping or unbounded result counts - v1 must protect local resources and downstream services with limits.
- Browser UI for search - clients may build UIs using progress tokens, but this project provides the MCP server and local service stack.
- Production hosted SaaS deployment - v1 targets local development and local project usage.

## Context

The initial user request is for a Codex-oriented MCP server that enables web search capabilities. The server should be launchable in a Docker container for local development and usable by other local projects. The search backend is SearXNG. Website scraping is handled by crawl4ai. The request emphasizes performance, privacy rotation, relevant results, noise filtering, progress reporting, and strict `safesearch=2` behavior.

The intended request pipeline is:

1. MCP client calls a search tool with a query and optional `n`.
2. Server emits a search-start progress token.
3. Server queries SearXNG with safe search enabled.
4. Server emits progress for search completion or failure.
5. Server runs an intelligent reranker over raw search results before scraping.
6. Server chooses the top bounded candidates and passes them to crawl4ai.
7. Server emits per-page crawl progress and failure information.
8. Server runs a noise-reduction layer over crawled content.
9. Server returns cleaned, ranked results with metadata and emits completion.

The user clarified privacy rotation as local rotation for v1. This means rotating local identifiers and session state rather than shipping full egress rotation.

## Constraints

- **Runtime**: The primary consumer is Codex via MCP, but the server should work with other local MCP clients.
- **Deployment**: Docker launch is required for local development and reuse by other local projects.
- **Search backend**: SearXNG is required for web search.
- **Scraping backend**: crawl4ai is required for website scraping.
- **Safe search**: SearXNG requests must use `safesearch=2` by default.
- **Result limits**: Default `n` is 5; configurable maximum is 20 for now.
- **Model layer**: Reranking and noise reduction use OpenAI GPT-5.4 mini-class models, with exact model IDs configurable so the implementation can track current OpenAI API names.
- **Progress reporting**: The MCP server must emit structured progress tokens for clients that want to stream progress to a UI layer.
- **Privacy boundary**: v1 supports local privacy rotation only; it must not present itself as an evasion or proxy system.
- **Performance**: The pipeline must limit concurrency, cap expensive operations, stream progress promptly, and avoid scraping more pages than needed.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Build an MCP server rather than a standalone CLI or web app | The core consumer is Codex and other local MCP clients | - Pending |
| Use Docker for local launch | Local projects need a repeatable, isolated stack | Phase 1 validated Docker Compose startup, localhost binding, health check, and MCP smoke verification |
| Use SearXNG for search | User explicitly selected SearXNG and it supports configurable engines and safe-search behavior | Phase 2 validated local SearXNG JSON search through Docker Compose |
| Enforce `safesearch=2` | User explicitly required strict safe search for search queries | Phase 2 hard-forces `safesearch=2` in the SearXNG client with no downgrade config |
| Use crawl4ai for scraping | User explicitly selected crawl4ai for website scraping | - Pending |
| Rerank before crawling | Crawling is expensive; ranking first keeps the crawl set small and relevant | Phase 2 validates selected-only crawl candidates from OpenAI reranking metadata |
| Run noise reduction after crawling | Search result snippets are insufficient for final cleanup; cleaned page content is the right input | - Pending |
| Default `n=5`, max `n=20` | Keeps local development fast and protects model/crawl budget while allowing client control | Phase 1 validated default `n=5`, configurable max, and hard cap of 20 in the deterministic stub |
| Expose progress enum documentation as an MCP resource | Clients need a stable contract for UI progress and SSE mapping | - Pending |
| Scope privacy rotation to local identifiers for v1 | Reduces result personalization without building proxy or abuse-oriented infrastructure | Phase 2 validates hourly local rotation and rate-limit enforcement without proxy/evasion behavior |
| Keep prompt templates exposed as resources where useful | MCP clients and developers benefit from inspectable prompts and override points | - Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

## Current State

Phase 2 is complete. The repository now has a Node.js 24 TypeScript MCP service that runs locally and through Docker Compose. It exposes Streamable HTTP at `/mcp`, a non-MCP health endpoint at `/healthz`, and a SearXNG-backed `search` tool that validates `query` and optional `n`, emits `SEARCH_START`, enforces strict safe search, applies local privacy rotation, reranks raw candidates with configurable OpenAI structured outputs, and returns selected crawl candidates plus selected/rejected ranking metadata. Phase 3 adds crawl4ai page scraping, post-crawl noise reduction, and final result assembly.

**After each phase transition** (via `$gsd-transition`):
1. Requirements invalidated? Move to Out of Scope with reason.
2. Requirements validated? Move to Validated with phase reference.
3. New requirements emerged? Add to Active.
4. Decisions to log? Add to Key Decisions.
5. "What This Is" still accurate? Update if drifted.

**After each milestone** (via `$gsd-complete-milestone`):
1. Full review of all sections.
2. Core Value check - still the right priority?
3. Audit Out of Scope - reasons still valid?
4. Update Context with current state.

---
*Last updated: 2026-05-27 after Phase 2 completion*
