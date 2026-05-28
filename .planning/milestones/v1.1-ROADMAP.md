# Roadmap: Websearch MCP

**Created:** 2026-05-27
**Granularity:** Coarse
**Execution:** Parallel where phase plans are independent
**Project Mode:** Brownfield feature milestone
**Current Milestone:** v1.1 Semantic Search and URL Extraction

## Overview

v1.1 adds two MCP-facing capabilities on top of the shipped v1.0 pipeline:

1. Semantic search: natural-language intent is converted into an optimized SearXNG query, while the original intent guides reranking, cleanup, snippets, and evidence.
2. URL crawl-clean: clients can provide a known URL and receive mostly full cleaned page text after artifact removal.

The roadmap continues phase numbering from v1.0.

## Milestones

| Milestone | Scope | Status | Archive |
|-----------|-------|--------|---------|
| v1.0 MVP | Phases 1-4 | Shipped 2026-05-28 | [v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md) |
| v1.1 Semantic Search and URL Extraction | Phases 5-6 | Complete | Current |

## Phases

### Phase 5: Semantic Intent Search

**Goal:** As an MCP agent client, I want to search with natural-language intent while the server generates an optimized SearXNG query and keeps my intent attached to ranking and cleanup, so that returned evidence answers what I meant rather than only matching keywords.
**Mode:** mvp

**Requirements:** SEM-01, SEM-02, SEM-03, SEM-04, SEM-05, INTENT-01, INTENT-02, INTENT-03, INTENT-04

**Success Criteria:**

1. A semantic search MCP tool accepts natural-language intent and optional `n`.
2. The server uses a configured OpenAI model to generate an optimized SearXNG query and records the generated query in response metadata.
3. Generated queries preserve safe search, result limits, local privacy rotation, and rate limiting.
4. The original intent is passed through reranking, crawl selection, cleanup, snippet generation, and evidence extraction.
5. Semantic search returns cited clean evidence targeted to the original intent, including metadata for generated query, ranking, crawl, cleanup, and partial/empty outcomes.
6. Retryable semantic query generation failures produce typed retryable errors instead of silent fallback behavior.

**Plans:** 4/4 plans complete

- [x] 05-01 — Semantic query generation core
- [x] 05-02 — Shared intent-aware search pipeline and classic `search.intent`
- [x] 05-03 — MCP `semantic_search` tool, semantic progress, logging, and errors
- [x] 05-04 — Contract, resources, prompts, README, and smoke coverage

**UI hint:** no

### Phase 6: URL Crawl-Clean Tool and Contract Updates

**Goal:** As a local MCP agent client, I want to provide a URL and receive cleaned mostly full page text with transparent metadata, so that I can inspect known sources without running a search first.
**Mode:** mvp

**Requirements:** URL-01, URL-02, URL-03, URL-04, URL-05, URL-06, URL-07, CONTRACT-01, CONTRACT-02, CONTRACT-03, CONTRACT-04, CONTRACT-05

**Success Criteria:**

1. A URL crawl-clean MCP tool accepts one URL, validates it, and rejects malformed, unsupported, local/internal, or unsafe targets.
2. The tool crawls the URL through crawl4ai with bounded timeouts, retry behavior, and resource limits consistent with the v1.0 crawl pipeline.
3. Cleanup removes dirty artifacts while preserving mostly full page text instead of producing search-style summaries.
4. The response includes source URL, title when available, crawl status, HTTP status when available, duration, cleanup status, filter summary, and complete/partial/empty status.
5. MCP resources, prompt resources, and the `contract` fallback describe both v1.1 tools.
6. Both tools emit ordered progress tokens, typed errors, and redaction-safe structured logs.
7. Automated coverage verifies happy paths and representative validation, model, crawl, and cleanup failure paths.

**Plans:** 3/3 plans complete

**UI hint:** no

## Requirement Coverage

| Phase | Requirements | Count |
|-------|--------------|-------|
| Phase 5 | SEM-01, SEM-02, SEM-03, SEM-04, SEM-05, INTENT-01, INTENT-02, INTENT-03, INTENT-04 | 9 |
| Phase 6 | URL-01, URL-02, URL-03, URL-04, URL-05, URL-06, URL-07, CONTRACT-01, CONTRACT-02, CONTRACT-03, CONTRACT-04, CONTRACT-05 | 12 |

**Coverage:**

- v1.1 requirements: 21 total
- Mapped to phases: 21
- Unmapped: 0

## Build Order Rationale

Phase 5 adds semantic intent handling to the existing search pipeline first because it reuses SearXNG, reranking, crawl, cleanup, and result assembly. Phase 6 then adds the direct URL tool and updates the shared MCP contract surfaces, progress docs, prompt resources, logs, and verification coverage for both new tools.

---
*Roadmap created: 2026-05-28*
*Last updated: 2026-05-28 after v1.1 milestone roadmap creation*
