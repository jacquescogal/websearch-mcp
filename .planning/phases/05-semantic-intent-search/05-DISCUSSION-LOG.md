# Phase 5: Semantic Intent Search - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-28
**Phase:** 5-Semantic Intent Search
**Areas discussed:** Tool shape, Query generation behavior, Intent-aware cleanup output, Metadata and progress visibility, Shared intent behavior

---

## Tool Shape

| Option | Description | Selected |
|--------|-------------|----------|
| `semantic_search` with `{ intent, n }` | Separate natural-language tool; server owns query generation. | yes |
| Add semantic mode to `search` | One tool, more complex existing contract. | |
| `semantic_search` with query hints | Allows optional steering hints. | |

**User's choice:** `semantic_search` with required `intent` and optional `n`.
**Notes:** Existing `search` remains classic. Response should reuse the current search schema with semantic metadata under `meta.semantic`. Documentation must clearly distinguish the tools everywhere: tool descriptions, `contract`, resources, prompt docs, and README. `semantic_search` is the recommended default for agent-style natural-language tasks.

---

## Query Generation Behavior

| Option | Description | Selected |
|--------|-------------|----------|
| Conservative optimized query | One concise normal search query. | |
| Search-operator aware | Allows operators broadly when useful. | |
| Multi-candidate internally, execute best one | Generate alternatives, select one, execute one query. | yes |

**User's choice:** Generate up to 3 query candidates internally and execute exactly one selected query.
**Notes:** Selected query is visible by default. Rejected query candidates are debug metadata only. `site:` or source/domain constraints are allowed only when explicit in the intent. Original intent and selected generated query are always preserved in `meta.semantic`.

---

## Intent-Aware Cleanup Output

| Option | Description | Selected |
|--------|-------------|----------|
| Intent-matched evidence excerpt | Similar shape to current search results, but intent-targeted. | |
| Direct answer style | Each result is more answer-like. | |
| Hybrid | Answer-oriented snippet plus grounded evidence excerpt. | yes |

**User's choice:** Hybrid output.
**Notes:** Snippet may synthesize from the crawled page only. Evidence excerpt remains citation/source grounded. No cross-page synthesis inside one result. Semantic cleanup should filter strictly against original intent and return empty metadata rather than filler results if everything fails. Include categorical intent match: `high`, `medium`, `low`.

---

## Metadata and Progress Visibility

| Option | Description | Selected |
|--------|-------------|----------|
| Add `QUERY_GENERATED` | New semantic stage between start and search results. | yes |
| Keep existing lifecycle | Query generation hidden under search start. | |
| Reuse rerank metadata only | Avoids new stage but is inaccurate. | |

**User's choice:** Add `QUERY_GENERATED`.
**Notes:** `semantic_search` progress total is `7`; classic `search` remains `6`. Default `meta.semantic` includes original intent, selected generated query, model, and short rationale. Rejected query candidates are debug-only. Contract/docs should include concrete examples for choosing semantic versus classic search.

---

## Shared Intent Behavior

| Option | Description | Selected |
|--------|-------------|----------|
| Add optional `intent` to classic `search` | Exact query remains client-controlled; cleanup/evidence becomes intent-aware. | yes |
| Defer optional `intent` | Keep Phase 5 only on new semantic tool. | |
| Add later in Phase 6 | Do it during contract work. | |

**User's choice:** Add optional `intent` to classic `search` in Phase 5.
**Notes:** `search({ query, n })` stays unchanged. `search({ query, intent, n })` skips query generation and does not emit `QUERY_GENERATED`, but uses `intent` for reranking, cleanup, snippets, evidence extraction, and metadata. `search.intent` appears in advanced examples only. Shared intent-aware cleanup should be used for now, with a future escape hatch for a separate semantic schema.

---

## the agent's Discretion

- Exact module boundaries and type names can be chosen during planning.
- Planner can decide whether query generation is a wrapper around the existing pipeline or a semantic pipeline variant, as long as the captured contracts are preserved.

## Deferred Ideas

- Separate semantic cleanup schema if shared cleanup becomes limiting.
- Multi-query fanout and merged evidence across query variants.
