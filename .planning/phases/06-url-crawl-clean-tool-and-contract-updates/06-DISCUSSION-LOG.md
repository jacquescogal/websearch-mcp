# Phase 6: URL Crawl-Clean Tool and Contract Updates - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-28
**Phase:** 6-URL Crawl-Clean Tool and Contract Updates
**Areas discussed:** Tool Identity, URL Safety Policy, Output Shape, Failure Semantics, Client Documentation

---

## Tool Identity

| Option | Description | Selected |
|--------|-------------|----------|
| `crawl_url` | Short, clear, matches "give URL, crawl it". | ✓ |
| `crawl_clean_url` | Explicit that it returns cleaned content. | |
| `fetch_url` | Familiar, but less clear that crawl4ai and cleanup are involved. | |

**User's choice:** `crawl_url`
**Notes:** The tool is for known-source inspection and should not run search or reranking.

---

## URL Safety Policy

| Option | Description | Selected |
|--------|-------------|----------|
| `https` and public `http` | Practical for the web while still rejecting private/local/internal targets. | ✓ |
| `https` only | Stricter, but rejects legitimate public HTTP-only pages. | |
| `https`, public `http`, and explicit redirect validation | Same accepted schemes with final-destination validation called out in the plan. | |

**User's choice:** Accept `https` and public `http`.
**Notes:** Reject private, local, internal, malformed, unsupported, and non-web targets. Preserve the non-proxy/non-evasion boundary.

---

## Output Shape

| Option | Description | Selected |
|--------|-------------|----------|
| `cleanedText` as mostly-full Markdown-like text | Preserves headings/lists/links enough for agents and matches crawl4ai's natural output. | ✓ |
| `cleanedText` as plain text only | Simpler, but loses useful structure. | |
| `content: { format: "markdown", text }` | More extensible, but heavier for v1.1. | |

**User's choice:** `cleanedText` as mostly-full Markdown-like text.
**Notes:** Cleanup should remove dirty artifacts, not summarize the page down to search-style evidence snippets.

---

## Failure Semantics

| Option | Description | Selected |
|--------|-------------|----------|
| Typed error | Do not return uncleaned raw crawl text as success; matches the phase requirement. | ✓ |
| `partial` with metadata only and no text | Useful diagnostics, but clients may treat it as a usable result. | |
| `empty` with cleanup failure metadata | Consistent with some search behavior, but hides that a source page was crawled. | |

**User's choice:** Typed error.
**Notes:** If cleanup fails after a successful crawl, return a structured typed error and do not expose raw uncleaned page text as success.

---

## Client Documentation

| Option | Description | Selected |
|--------|-------------|----------|
| Strong decision table | `semantic_search` for intent, `search` for exact query/control, `crawl_url` for known source inspection. | ✓ |
| Minimal contract entries only | Enough for protocol clients, less guidance. | |
| Prompt templates plus decision table | More helpful, but more documentation to maintain. | |

**User's choice:** Strong decision table.
**Notes:** The docs should make client choice explicit across all exposed v1.1 tools.

---

## the agent's Discretion

- Exact internal module layout, schema names, progress stage constants, and test organization.
- Whether redirect/final-target validation lives in the URL tool wrapper or a shared crawl wrapper, provided unsafe destinations cannot be returned as success.

## Deferred Ideas

- Batch URL crawling.
- Structured URL extraction schemas.
- Multiple output variants beyond Markdown-like `cleanedText`.
