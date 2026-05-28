# Roadmap: Websearch MCP

**Created:** 2026-05-27
**Granularity:** Coarse
**Execution:** Parallel where phase plans are independent
**Project Mode:** Vertical MVP

## Overview

The roadmap builds a usable local MCP server in four phases. Each phase keeps the system runnable while adding one major slice of capability: server/runtime foundation, search and ranking, crawl and cleanup, then MCP polish, resources, and verification.

## Phases

### Phase 1: MCP Runtime Foundation

**Goal:** As a local developer, I want to start the Docker stack, connect an MCP client, call a stubbed search tool, and receive structured progress, so that I can prove the local MCP runtime foundation works.
**Mode:** mvp

**Requirements:** MCP-01, RUN-01, RUN-02, RUN-03, RUN-04, PROG-01

**Success Criteria**:

1. Docker Compose starts the MCP server and any required local service placeholders with documented environment configuration.
2. Codex or another local MCP client can connect to the server using documented MCP configuration.
3. The server exposes a search tool that validates query and `n` inputs and returns a deterministic stub response.
4. The server emits `SEARCH_START` before processing the stubbed request.
5. Local development commands and environment variables are documented well enough to run from a clean checkout.

**Plans:** 2/2 plans complete
Plans:
**Wave 1**

- [x] 01-01-PLAN.md — Create the Node/TypeScript MCP runtime, `/healthz`, `/mcp`, deterministic search tool, tests, and SDK smoke client.

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 01-02-PLAN.md — Add Docker Compose runtime, env example, README, and Dockerized health/smoke verification.

**UI hint:** no

### Phase 2: Safe Search, Reranking, and Local Privacy Rotation

**Goal:** As a local MCP client, I want to run safe SearXNG searches with reranked candidates and local privacy rotation, so that I receive relevant low-noise web evidence while development stays predictable.
**Mode:** mvp

**Requirements:** SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05, RANK-01, RANK-02, RANK-03, RANK-04, PRIV-01, PRIV-02, PRIV-04

**Success Criteria**:

1. Search requests call SearXNG with `safesearch=2` enforced by default.
2. `n` defaults to 5 and cannot exceed the configured maximum of 20.
3. Raw SearXNG results are reranked by the configured OpenAI model before crawl candidates are selected.
4. Ranking output includes enough score or rationale metadata to debug ordering.
5. Local privacy rotation resets or varies session identifiers, cookies, user agent selection, cache state, and timing within configured safety limits.

**Plans:** 3/4 plans complete, 1 gap-closure plan ready
Plans:
**Wave 1**

- [x] 02-01-PLAN.md — Replace the deterministic stub with real SearXNG search, strict `safesearch=2`, preserved result caps, and Docker SearXNG wiring.

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02-02-PLAN.md — Add OpenAI Responses API structured reranking, full selected/rejected metadata, and selected-only crawl candidates.

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 02-03-PLAN.md — Add fixed one-hour local privacy rotation for session, cookie, user-agent, cache, and timing state with clear failure behavior.

**UI hint:** no

### Phase 3: Crawl, Noise Reduction, and Result Assembly

**Goal:** As a local MCP agent client, I want to call the MCP server and receive n relevant, clean search results, so that I can use web evidence without manually crawling or filtering pages.
**Mode:** mvp

**Requirements:** CRAWL-01, CRAWL-02, CRAWL-03, CRAWL-04, NOISE-01, NOISE-02, NOISE-03, NOISE-04, PERF-01, PERF-02

**Success Criteria**:

1. crawl4ai receives only reranked top candidates rather than the full search result set.
2. Crawl execution uses bounded concurrency and configured timeouts.
3. Failed crawls are represented in result metadata without failing the whole request when usable results remain.
4. Noise reduction removes duplicate, irrelevant, unsafe, boilerplate-heavy, or low-information content while preserving citations.
5. The final response contains cleaned content, source URLs, ranking metadata, crawl metadata, and optional filter reasons.

**Plans:** 3/3 plans complete
Plans:
**Wave 1**

- [x] 03-01-PLAN.md — Add crawl4ai service wiring, bounded post-rerank crawl execution, retry-once behavior, and crawl failure metadata.

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 03-02-PLAN.md — Add OpenAI structured cleanup, clean evidence assembly, filter summaries, and debug-only full text.

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 03-03-PLAN.md — Add two-pass fallback crawling, complete/partial/empty status semantics, count metadata, and Phase 3 runtime docs.

**UI hint:** no

### Phase 4: MCP Contract, Resources, Observability, and Verification

**Goal:** As a developer integrating with the MCP server, I want to access the full MCP contract, stable progress-token documentation, prompt templates, structured errors, logs, and verification coverage, so that I can build, debug, and validate my integration reliably.
**Mode:** mvp

**Requirements:** MCP-02, MCP-03, MCP-04, MCP-05, PROG-02, PROG-03, PROG-04, PRIV-03, PERF-03, PERF-04

**Success Criteria**:

1. The search tool returns the final structured result schema expected by MCP clients.
2. A resource documents all progress enums, their meanings, payload fields, and expected lifecycle order.
3. Prompt template resources expose reranking and noise-reduction prompts or templates for inspection.
4. Typed errors distinguish search, ranking, crawling, cleanup, configuration, and safety failures.
5. Structured logs and automated verification cover the happy path plus representative failure paths.

**Plans:** 4/5 plans complete, 1 gap-closure plan ready
Plans:
**Wave 1**

- [x] 04-01-PLAN.md — Add final v1 search output schema, fixed progress lifecycle, and typed MCP search errors.

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 04-02-PLAN.md — Add MCP resources for progress and prompt contracts plus active `rerank`/`cleanup` prompt registrations.
- [x] 04-03-PLAN.md — Add redaction-safe structured logs, full MCP smoke verification, typed-error smoke mode, and final contract docs.

**Wave 3** *(gap closure from UAT)*

- [x] 04-04-PLAN.md — Add stale-runtime diagnostics, a tool-visible contract fallback, and deterministic typed-error smoke.

**Wave 4** *(gap closure from repeat UAT)*

- [ ] 04-05-PLAN.md — Degrade retryable cleanup model failures into cleanup_failed metadata instead of failing the whole search contract.

**UI hint:** no

## Requirement Coverage

| Phase | Requirements | Count |
|-------|--------------|-------|
| Phase 1 | MCP-01, RUN-01, RUN-02, RUN-03, RUN-04, PROG-01 | 6 |
| Phase 2 | SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05, RANK-01, RANK-02, RANK-03, RANK-04, PRIV-01, PRIV-02, PRIV-04 | 12 |
| Phase 3 | CRAWL-01, CRAWL-02, CRAWL-03, CRAWL-04, NOISE-01, NOISE-02, NOISE-03, NOISE-04, PERF-01, PERF-02 | 10 |
| Phase 4 | MCP-02, MCP-03, MCP-04, MCP-05, PROG-02, PROG-03, PROG-04, PRIV-03, PERF-03, PERF-04 | 10 |

**Coverage:**

- v1 requirements: 38 total
- Mapped to phases: 38
- Unmapped: 0

## Build Order Rationale

Phase 1 establishes the runnable local contract before external systems are wired in. Phase 2 adds search and ranking before crawling so expensive crawl work is bounded from the start. Phase 3 adds crawl and cleanup once candidate selection exists. Phase 4 hardens the MCP-facing contract, resources, observability, and verification once the pipeline behavior is real.

---
*Roadmap created: 2026-05-27*
*Last updated: 2026-05-28 after repeat Phase 4 UAT diagnosis*
