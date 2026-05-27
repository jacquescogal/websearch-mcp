# Phase 4: MCP Contract, Resources, Observability, and Verification - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-28
**Phase:** 4-MCP Contract, Resources, Observability, and Verification
**Areas discussed:** Progress Token Lifecycle, MCP Resources And Prompts, Search Contract And Typed Errors, Structured Logs And Verification

---

## Progress Token Lifecycle

| Option | Description | Selected |
|--------|-------------|----------|
| Stage transitions only | Emit one token per major stage. Lower noise and simpler for clients. | |
| Stage transitions plus aggregate counts | Emit major stage tokens plus searched, selected, crawled, failed, retained, and filtered counts. | ✓ |
| Per-page crawl updates too | Emit crawl progress for each candidate/page. More detailed, but noisier. | |

**User's choice:** Stage transitions plus aggregate counts.
**Notes:** User selected aggregate counts without per-page noise.

| Option | Description | Selected |
|--------|-------------|----------|
| Single final failure token | Emit one `SEARCH_FAILED` token with typed error metadata. | ✓ |
| Stage-specific failure tokens | Emit separate failure tokens such as `RERANK_FAILED` and `CRAWL_FAILED`. | |
| Both stage-specific and final failure | Emits more events and requires client dedupe. | |

**User's choice:** Single final failure token.
**Notes:** Typed errors carry detailed failure data.

| Option | Description | Selected |
|--------|-------------|----------|
| Always emit `SEARCH_COMPLETE` | Use one final success token for complete, partial, and empty outcomes. | ✓ |
| Emit separate `SEARCH_PARTIAL` and `SEARCH_EMPTY` tokens | More explicit, but makes valid no-result outcomes look closer to errors. | |
| Emit no final success token | Let the tool result itself be the completion signal. | |

**User's choice:** Always emit `SEARCH_COMPLETE`.
**Notes:** `partial` and `empty` remain completed outcomes.

| Option | Description | Selected |
|--------|-------------|----------|
| Coarse fixed sequence | Use a fixed total and increment by major stage. | ✓ |
| Dynamic count-based progress | Change total based on selected/crawled candidates. | |
| Keep numeric fields minimal | Use `progress: 1, total: 1` everywhere and put real progress in `_meta`. | |

**User's choice:** Coarse fixed sequence.
**Notes:** Detailed data belongs in `_meta`.

---

## MCP Resources And Prompts

| Option | Description | Selected |
|--------|-------------|----------|
| `websearch://...` URIs | Internal MCP resource scheme tied to this server. | ✓ |
| `docs://...` and `prompts://...` URIs | Clear categories, less tied to this server. | |
| Plain file-like paths | Familiar, but can look like HTTP routes. | |

**User's choice:** `websearch://...` URIs.
**Notes:** Examples include `websearch://progress`, `websearch://prompts/rerank`, and `websearch://prompts/cleanup`.

| Option | Description | Selected |
|--------|-------------|----------|
| Developer instructions only | Expose exact rerank and cleanup developer prompt text. | |
| Developer instructions plus schema notes | Include prompt text, expected structured-output shape, env var, and validation constraints. | ✓ |
| Full implementation contract | Include prompts, schemas, examples, env vars, and failure behavior. | |

**User's choice:** Developer instructions plus schema notes.
**Notes:** Avoid duplicating the full README/tests contract.

| Option | Description | Selected |
|--------|-------------|----------|
| JSON only | Easier for clients to parse and verify. | |
| Markdown only | Easier for humans to read. | |
| JSON resources for contracts, Markdown text inside fields | Stable machine-readable objects with human-readable descriptions/prompt text. | ✓ |

**User's choice:** JSON resources for contracts, Markdown text inside fields.
**Notes:** Applies to progress docs and prompt templates.

| Option | Description | Selected |
|--------|-------------|----------|
| Rerank and cleanup only | Expose current active OpenAI prompts. | ✓ |
| Rerank, cleanup, and future search/crawl prompts | More forward-looking, but documents inactive prompt resources. | |
| One combined AI contract resource only | Smaller resource list, less convenient for specific prompt access. | |

**User's choice:** Rerank and cleanup only.
**Notes:** Future prompt resources stay out of scope.

---

## Search Contract And Typed Errors

| Option | Description | Selected |
|--------|-------------|----------|
| Freeze current schema exactly | Treat current fields as the v1 contract. | |
| Freeze current schema plus add explicit contract docs/tests | Keep current shape and document it as v1. | |
| Allow small schema cleanup during Phase 4 | Permit limited cleanup if it improves clarity. | ✓ |

**User's choice:** Allow small schema cleanup during Phase 4.
**Notes:** User wants the v1 contract polished before freezing.

| Option | Description | Selected |
|--------|-------------|----------|
| Additive only | New fields are okay, but no renames/removals. | |
| Additive plus rename unclear metadata fields | Allow limited renames if tests/docs are updated. | ✓ |
| Full restructuring if cleaner | Let planner reshape response deeply. | |

**User's choice:** Additive plus rename unclear metadata fields.
**Notes:** Full restructuring is not intended.

| Option | Description | Selected |
|--------|-------------|----------|
| JSON-RPC error with typed `data` | Use JSON-RPC code plus structured error metadata. | ✓ |
| Normal tool result with `status: "error"` | Easier for clients that only inspect results, but conflates paths. | |
| Both JSON-RPC error and a partial structured result when possible | Rich, but requires nuanced client handling. | |

**User's choice:** JSON-RPC error with typed `data`.
**Notes:** Error data should include `errorCode`, `stage`, `retryable`, and `safeMessage`.

| Option | Description | Selected |
|--------|-------------|----------|
| Short safe message only | Details stay in logs. | |
| Safe message plus stage and stable code | Clients can react without leaking internals. | ✓ |
| Include sanitized upstream message too | Useful for local debugging, but riskier. | |

**User's choice:** Safe message plus stage and stable code.
**Notes:** Raw upstream messages are not included by default.

| Option | Description | Selected |
|--------|-------------|----------|
| No, keep completed partial/empty outcomes as normal results | Preserves Phase 3 completed outcome semantics. | ✓ |
| Only if every candidate fails | Conflicts with Phase 3 empty-status decision. | |
| Yes, any crawl/cleanup failure should error | Strict, but undermines best-effort search. | |

**User's choice:** No, keep completed partial/empty outcomes as normal results.
**Notes:** Typed errors represent execution failure, not valid best-effort no-result outcomes.

---

## Structured Logs And Verification

| Option | Description | Selected |
|--------|-------------|----------|
| Minimal lifecycle only | Request ID, stage, status, duration. | |
| Lifecycle plus aggregate counts | Request ID, query hash, requested/returned counts, stage durations, crawl failures, cleanup filtered counts. | ✓ |
| Detailed per-candidate logs | Candidate IDs, URLs, durations, failure reasons, filter reasons. | |

**User's choice:** Lifecycle plus aggregate counts.
**Notes:** Supports local debugging without logging raw content.

| Option | Description | Selected |
|--------|-------------|----------|
| Raw page content only | Do not log crawled markdown or cleaned excerpts. | |
| Raw page content plus query text | Log a query hash instead of raw query. | ✓ |
| Raw page content, query text, URLs, and snippets | Most private, but makes local debugging harder. | |

**User's choice:** Raw page content plus query text.
**Notes:** Query text is replaced with a hash in logs.

| Option | Description | Selected |
|--------|-------------|----------|
| MCP tool call only | Call `search`, verify structured content, and check progress events. | |
| Tool plus resources/prompts | Call `search`, list/read resources, list/get prompts, and verify progress events. | ✓ |
| Full Docker plus live SearXNG/crawl/OpenAI path | Closest to reality, but slower and credential-dependent. | |

**User's choice:** Tool plus resources/prompts.
**Notes:** Smoke verification should cover Phase 4 resources and prompts.

| Option | Description | Selected |
|--------|-------------|----------|
| Unit fixtures only | Keep smoke focused on happy-path MCP contract. | |
| Smoke one typed error path too | Add a deterministic MCP smoke path for one known typed error. | ✓ |
| Full matrix of failure smoke tests | More coverage, but slower and brittle. | |

**User's choice:** Smoke one typed error path too.
**Notes:** Broader failure matrix can stay in unit fixtures.

---

## the agent's Discretion

- Exact enum names beyond locked `SEARCH_COMPLETE` and `SEARCH_FAILED`.
- Exact resource JSON field names.
- Module boundaries for resources, prompts, logging, progress, and error mapping.
- Query hash algorithm and request ID format.
- Test fixture structure and how to trigger the deterministic typed-error smoke path.

## Deferred Ideas

None.
