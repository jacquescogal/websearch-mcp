# Websearch MCP

## What This Is

Websearch MCP is a local-first MCP server that gives Codex and other local projects web search and website scraping capabilities through a Docker-launchable development stack. It uses SearXNG for search, crawl4ai for page scraping, and an OpenAI-powered relevance layer to rank and clean results before returning them to MCP clients.

The server is not a proxy. It provides privacy-conscious local rotation of search and crawl identifiers so results are less polluted by preference signals and the system behaves more predictably during local development.

## Core Value

Return the most relevant, low-noise web evidence to MCP clients with transparent progress updates and reproducible local operation.

## Current State: v1.1 Shipped

v1.1 shipped on 2026-05-28. The project now supports three main MCP evidence paths:

- `search`: direct keyword/query search through SearXNG, with optional `intent` that guides ranking and cleanup without changing the executed query.
- `semantic_search`: natural-language intent search where the server generates an optimized SearXNG query and preserves the original intent through ranking, crawl selection, cleanup, snippets, and evidence.
- `crawl_url`: direct URL crawl-clean extraction that skips search and reranking, then returns mostly full cleaned page text with transparent crawl and cleanup metadata.

The next milestone has not been defined yet.

## Requirements

### Validated

- [x] v1.0 provides a Docker-launched Streamable HTTP MCP runtime with `/healthz`, `/mcp`, SDK smoke verification, and local development documentation.
- [x] v1.0 exposes web search and webpage scraping capabilities to Codex and other local MCP clients.
- [x] v1.0 uses SearXNG for web search with `safesearch=2` hard-forced by default.
- [x] v1.0 defaults search result count to `n=5`, allows client configuration, and caps requests at a configurable maximum of 20.
- [x] v1.0 reranks raw search results with configurable OpenAI GPT-5.4 mini-class models before selecting crawl candidates.
- [x] v1.0 uses crawl4ai after reranking with bounded concurrency, timeouts, retry-once behavior, partial/empty status semantics, and crawl metadata.
- [x] v1.0 removes noisy, duplicate, irrelevant, unsafe, boilerplate-heavy, and low-information content through structured cleanup, preserving citations and filter metadata.
- [x] v1.0 emits ordered structured progress tokens and documents the progress lifecycle for MCP clients.
- [x] v1.0 exposes MCP resources, prompt templates, a tool-visible contract fallback, typed errors, redaction-safe logs, and smoke verification coverage.
- [x] v1.0 supports local hourly privacy rotation for session identifiers, cookies, user agents, cache state, request timing, and rate-limit state without presenting as a proxy or evasion system.
- [x] v1.0 keeps expensive work bounded through candidate caps, crawl limits, timeouts, rate limits, and no original-order fallback when reranking is required.
- [x] v1.1 adds `semantic_search`, which accepts natural-language intent, generates an optimized SearXNG query, and keeps the original intent attached to ranking, crawling, cleanup, snippets, and evidence.
- [x] v1.1 adds optional `intent` to classic `search`, allowing callers to keep a fixed query while making ranking and cleanup answer the intended information need.
- [x] v1.1 adds `crawl_url`, which validates one public HTTP(S) URL, crawls it through crawl4ai, removes dirty page artifacts, and returns mostly full cleaned page text.
- [x] v1.1 keeps progress tokens, typed errors, redaction-safe logs, tool-choice documentation, prompt resources, and smoke coverage aligned across `search`, `semantic_search`, `crawl_url`, and `contract`.

### Active

- [ ] Define the next milestone requirements with `$gsd-new-milestone`.

### Out of Scope

- Acting as a general-purpose proxy - the server is an MCP web search and scraping service, not a tunneling or forwarding proxy.
- Built-in third-party proxy, VPN, or Tor orchestration for v1 - v1 focuses on local privacy rotation and may define future hooks for external egress providers.
- Circumventing access controls, paywalls, CAPTCHAs, or explicit site restrictions - the system should fail clearly rather than bypass protected resources.
- Unlimited scraping or unbounded result counts - v1 must protect local resources and downstream services with limits.
- Browser UI for search - clients may build UIs using progress tokens, but this project provides the MCP server and local service stack.
- Production hosted SaaS deployment - v1 targets local development and local project usage.

## Context

The initial user request was for a Codex-oriented MCP server that enables web search capabilities. The server should be launchable in a Docker container for local development and usable by other local projects. The search backend is SearXNG. Website scraping is handled by crawl4ai. The request emphasizes performance, privacy rotation, relevant results, noise filtering, progress reporting, and strict `safesearch=2` behavior.

The classic search request pipeline is:

1. MCP client calls a search tool with a query and optional `n`.
2. Server emits a search-start progress token.
3. Server queries SearXNG with safe search enabled.
4. Server emits progress for search completion or failure.
5. Server runs an intelligent reranker over raw search results before scraping.
6. Server chooses the top bounded candidates and passes them to crawl4ai.
7. Server emits per-page crawl progress and failure information.
8. Server runs a noise-reduction layer over crawled content.
9. Server returns cleaned, ranked results with metadata and emits completion.

v1.1 added two paths:

1. `semantic_search` first turns natural-language intent into an optimized SearXNG query, then passes the original intent through the existing search, rerank, crawl, cleanup, snippet, and evidence layers.
2. `crawl_url` accepts a known URL, validates it as a safe public HTTP(S) target, crawls it directly through crawl4ai, and applies URL-specific cleanup that preserves mostly full page text.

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
| Build an MCP server rather than a standalone CLI or web app | The core consumer is Codex and other local MCP clients | v1.0 shipped a Streamable HTTP MCP server |
| Use Docker for local launch | Local projects need a repeatable, isolated stack | v1.0 Docker Compose launches MCP server, SearXNG, and crawl4ai |
| Use SearXNG for search | User explicitly selected SearXNG and it supports configurable engines and safe-search behavior | v1.0 validates local SearXNG JSON search through Docker Compose |
| Enforce `safesearch=2` | User explicitly required strict safe search for search queries | v1.0 hard-forces `safesearch=2` in the SearXNG client with no downgrade path |
| Use crawl4ai for scraping | User explicitly selected crawl4ai for website scraping | v1.0 uses crawl4ai after reranking with bounded crawl metadata |
| Rerank before crawling | Crawling is expensive; ranking first keeps the crawl set small and relevant | v1.0 validates selected-only crawl candidates from OpenAI reranking metadata |
| Run noise reduction after crawling | Search result snippets are insufficient for final cleanup; cleaned page content is the right input | v1.0 uses structured cleanup over crawled content and returns filter summaries |
| Default `n=5`, max `n=20` | Keeps local development fast and protects model/crawl budget while allowing client control | v1.0 validates default `n=5`, configurable max, and hard cap of 20 |
| Expose progress enum documentation as an MCP resource | Clients need a stable contract for UI progress and SSE mapping | v1.0 exposes progress docs through resources and the `contract` fallback tool |
| Scope privacy rotation to local identifiers for v1 | Reduces result personalization without building proxy or abuse-oriented infrastructure | v1.0 validates hourly local rotation and rate-limit enforcement without proxy/evasion behavior |
| Keep prompt templates exposed as resources where useful | MCP clients and developers benefit from inspectable prompts and override points | v1.0 exposes rerank and cleanup prompt contracts |
| Add semantic search as a separate tool rather than replacing classic search | Clients need to distinguish generated-query behavior from fixed-query behavior | v1.1 exposes `semantic_search` and documents when to use it |
| Allow optional `intent` on classic search | A caller may already know the exact query but still want intent-aware snippets and evidence | v1.1 classic `search` keeps the executed query fixed and skips query generation |
| Keep direct URL extraction separate from search | Known-source inspection should skip SearXNG and reranking entirely | v1.1 exposes `crawl_url` with URL-specific validation, progress, cleanup, and metadata |
| Return mostly full cleaned text for `crawl_url` | URL extraction is for known-source inspection, not search-result summarization | v1.1 URL cleanup removes page artifacts without reducing output to a short snippet |

## Evolution

This document evolves at phase transitions and milestone boundaries.

## Current State

v1.0 MVP shipped on 2026-05-28. The repository now has a Docker-launched Node.js 24 TypeScript MCP service exposing `/mcp` and `/healthz`, SearXNG-backed safe search, OpenAI structured reranking, crawl4ai scraping, OpenAI cleanup, local hourly privacy rotation, stable progress documentation, prompt resources, typed errors, redaction-safe logs, smoke verification, and a tool-visible contract fallback.

The v1.0 planning record is archived under `.planning/milestones/`. Known closeout governance gaps were accepted by the user at milestone completion and are tracked in `.planning/STATE.md`.

v1.1 is scoped to two additive MCP capabilities: intent-aware semantic search and direct URL crawl-clean extraction. The milestone should reuse the existing SearXNG, crawl4ai, OpenAI model, progress, logging, and typed-error contracts rather than replacing the v1.0 pipeline.

v1.1 shipped on 2026-05-28. The v1.1 planning record is archived under `.planning/milestones/`. The milestone was completed by explicit user approval without a separate `v1.1-MILESTONE-AUDIT.md`; the open-artifact audit was clean, all requirements were checked complete, and user-directed UAT for Phase 6 passed with remaining tests skipped by request.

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
*Last updated: 2026-05-28 after v1.1 milestone completion*
