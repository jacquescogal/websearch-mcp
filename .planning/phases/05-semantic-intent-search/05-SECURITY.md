---
phase: 05
slug: semantic-intent-search
status: verified
threats_open: 0
asvs_level: 1
created: 2026-05-28
---

# Phase 05 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| MCP semantic search input | Client-supplied `intent`, `query`, and `n` enter validation, logging, model prompts, and search execution. | User intent/query text, requested count |
| OpenAI model boundary | Semantic query, rerank, and cleanup prompts send bounded structured inputs to configured OpenAI models. | Intent, search candidates, crawled markdown excerpts |
| Search and crawl backends | Generated or supplied queries go to SearXNG; selected URLs go to crawl4ai. | Search query, URLs, crawl results |
| MCP progress and structured logs | Runtime lifecycle data leaves pipeline internals for clients and local logs. | Progress stages, counts, hashes, typed error metadata |
| Contract resources and prompts | MCP clients can inspect tool-choice docs and prompt contracts. | Public prompt instructions, schema notes, reason codes |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-05-01 | Tampering | semantic query model output | mitigate | `semanticQueryDecisionSchema` validates selected/rejected query shape, caps generated candidates at 3, and `semantic_search` executes only `selectedQuery.query`. Covered by `test/semantic-query.test.ts` and `test/semantic-search-tool.test.ts`. | closed |
| T-05-02 | Information Disclosure | typed errors | mitigate | `toMcpSearchError` maps semantic query failures to stable safe messages and typed codes without returning raw provider messages. Covered by semantic error tests. | closed |
| T-05-03 | Abuse/Evasion | generated query | mitigate | `semanticQueryDeveloperInstructions` preserves safe-search boundary, forbids proxy/evasion/bypass framing, and limits site/source constraints to explicit intent. | closed |
| T-05-04 | Denial of Service | model call | mitigate | Semantic query generation uses configured OpenAI timeout, max output tokens, and `maxRetries: 0`. | closed |
| T-05-05 | Tampering | cleanup model output | mitigate | Cleanup validates candidate IDs, duplicate/overlap state, citation URL equality, excerpt length, restricted candidates, required `answerSnippet`, required `intentMatch`, and low-match retention rules. | closed |
| T-05-06 | Information Disclosure | debug metadata | mitigate | Pipeline keeps full cleaned content behind `WEBSEARCH_DEBUG_METADATA`; logs only hashes, stages, counts, and typed errors. Contract docs state debug/rejected fields are not default metadata. | closed |
| T-05-07 | Spoofing | answer snippet | mitigate | Cleanup prompt requires excerpts/snippets from crawled page content; validation requires citation URL to match the crawled candidate URL and rejects cross-candidate citation mismatch. | closed |
| T-05-08 | Denial of Service | stricter filtering | accept | All-filtered outcomes return bounded `empty` or `partial` responses with cleanup metadata; pipeline does not crawl unboundedly and remains capped by `WEBSEARCH_CRAWL_MAX_PAGES`. | closed |
| T-05-09 | Information Disclosure | logs | mitigate | `createSearchLifecycleLogger` hashes raw query/intent, records tool/stage/count/error metadata only, and tests assert raw intent, generated query, API keys, and provider messages are absent. | closed |
| T-05-10 | Repudiation | progress lifecycle | mitigate | `semantic_search` emits ordered `SEARCH_START`, `QUERY_GENERATED`, pipeline stages, and final `SEARCH_COMPLETE` or `SEARCH_FAILED`; tests cover success and failure progress. | closed |
| T-05-11 | Denial of Service | semantic tool | mitigate | Semantic search reuses existing result validation, local rate limits, search timeout, crawl concurrency, crawl max pages, and OpenAI timeout/token limits. | closed |
| T-05-12 | Tampering | tool registration | mitigate | Server registers `search`, `semantic_search`, and `contract`; tests assert registration, classic search progress remains total 6, and semantic search progress is total 7. | closed |
| T-05-13 | Tampering | contract docs | mitigate | Contract/resource/prompt tests assert distinct `search` and `semantic_search` descriptions, tool-choice examples, and advanced `search.intent` guidance. | closed |
| T-05-14 | Information Disclosure | prompt/docs | mitigate | Prompt/resource docs expose instructions, schema notes, env var names, and reason codes only; README states no API keys, raw provider errors, logs, or crawled content are exposed. | closed |
| T-05-15 | Repudiation | smoke verification | mitigate | `scripts/smoke-mcp.ts` checks `semantic_search`, contract guidance, `QUERY_GENERATED`, resources, and prompt listings; typed-error smoke remains deterministic. | closed |
| T-05-16 | Spoofing | tool choice guidance | mitigate | `websearch://tool-choice`, `contract`, README, and tests distinguish semantic natural-language intent from exact classic query control and advanced exact-query-plus-intent usage. | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-05-01 | T-05-08 | Stricter intent-aware filtering can yield `empty` results. This is acceptable because the pipeline stays bounded, returns metadata, and does not retry with unbounded crawl/search expansion. | project owner | 2026-05-28 |

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-05-28 | 16 | 16 | 0 | Codex |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-05-28
