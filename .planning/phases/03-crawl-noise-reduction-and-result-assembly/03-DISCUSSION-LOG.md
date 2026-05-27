# Phase 3: Crawl, Noise Reduction, and Result Assembly - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-27
**Phase:** 03-crawl-noise-reduction-and-result-assembly
**Areas discussed:** Clean result shape, `n` after filtering, Failure behavior, Cleanup strictness

---

## Clean Result Shape

### How much cleaned content should each result include?

| Option | Description | Selected |
|--------|-------------|----------|
| Evidence excerpt | Return a concise cleaned extract per result, enough for an agent to cite and reason from without dumping the page. | yes |
| Full cleaned markdown | Return the full crawl4ai-cleaned page content when available, capped by configured size limits. | |
| Hybrid | Return a concise excerpt in `results[]`, plus optional fuller cleaned markdown in metadata/debug fields when enabled. | |

**User's choice:** Evidence excerpt
**Notes:** Normal responses should be clean evidence, not full scraped content.

### What should happen to full cleaned page text from crawl4ai?

| Option | Description | Selected |
|--------|-------------|----------|
| Do not return it | Use it only internally to create the evidence excerpt. | |
| Debug only | Include it only when debug metadata is enabled and size-capped. | yes |
| Always include capped markdown | Include excerpt plus capped cleaned markdown in every result. | |

**User's choice:** Debug only
**Notes:** This preserves debuggability without bloating normal responses.

### How should excerpts be sized?

| Option | Description | Selected |
|--------|-------------|----------|
| Short | Around 500-800 characters per result. | |
| Medium | Around 1,500-2,500 characters per result. | |
| Configurable cap | Default to a medium excerpt, with an environment-configured maximum. | yes |

**User's choice:** Configurable cap
**Notes:** Local deployments can tune verbosity and cost.

### Which fields should be present on each retained clean result?

| Option | Description | Selected |
|--------|-------------|----------|
| Minimal evidence fields | Title, URL, snippet, evidence excerpt, rank, score, crawl status. | |
| Full trace fields | Minimal fields plus candidate ID, rank reason, crawl timing, HTTP metadata where available, cleanup reason/decision. | |
| Split normal/debug | Normal result has minimal evidence fields; metadata/debug has full trace fields. | yes |

**User's choice:** Split normal/debug
**Notes:** Keep default payload clean while preserving a full audit trail in metadata/debug.

---

## `n` After Filtering

### If cleanup filters out some reranked/crawled candidates, what should the server do?

| Option | Description | Selected |
|--------|-------------|----------|
| Return fewer than `n` | Crawl exactly the top `n`; if cleanup rejects some, return the clean subset with filter reasons. | |
| Over-crawl to fill `n` | Crawl more than `n` candidates from the reranked list until it gets `n` clean results or hits a configured work cap. | |
| Two-pass fallback | Crawl top `n` first; only crawl extra candidates if cleanup would return too few results. | yes |

**User's choice:** Two-pass fallback
**Notes:** Normal path remains efficient, with bounded fallback for cleaner result counts.

### What is the minimum acceptable response when fewer clean results remain?

| Option | Description | Selected |
|--------|-------------|----------|
| At least one clean result | Return partial success if any clean result survives. | |
| Best effort with explicit count | Return zero or more clean results, but mark the response partial/empty and include filter/failure reasons. | yes |
| Fail if below requested `n` | Treat fewer than requested clean results as a failed search. | |

**User's choice:** Best effort with explicit count
**Notes:** Partial or empty evidence is acceptable when explicitly represented.

### How should the response communicate that it returned fewer than requested?

| Option | Description | Selected |
|--------|-------------|----------|
| Top-level status | Include a top-level `complete`, `partial`, or `empty` status. | |
| Metadata only | Keep the top-level response shape stable and put requested/returned/filtered counts in `meta`. | |
| Both | Use a simple top-level status plus detailed counts/reasons in metadata. | yes |

**User's choice:** Both
**Notes:** Simple clients and debugging clients are both supported.

### How far may the fallback crawl go when trying to fill `n`?

| Option | Description | Selected |
|--------|-------------|----------|
| Up to rerank candidate limit | Use the existing reranked candidate pool cap. | |
| Separate crawl candidate cap | Add a dedicated configurable cap lower than or equal to the rerank pool. | yes |
| Fixed multiplier | Crawl up to `n * 2`, never exceeding the reranked candidate pool. | |

**User's choice:** Separate crawl candidate cap
**Notes:** Crawl cost should be independently bounded.

---

## Failure Behavior

### If crawl4ai fails for one candidate, what should happen?

| Option | Description | Selected |
|--------|-------------|----------|
| Keep failed candidate in metadata only | Do not include it in `results[]`; record status and reason in debug/meta. | |
| Include failed candidate as a result | Keep title/URL/snippet with failed crawl status and no evidence excerpt. | |
| Retry once, then metadata only | Retry transient crawl failures once before excluding from `results[]`. | yes |

**User's choice:** Retry once, then metadata only
**Notes:** Flaky crawls get one recovery attempt without polluting clean evidence results.

### If the cleanup/model step fails for a crawled candidate, what should happen?

| Option | Description | Selected |
|--------|-------------|----------|
| Fail the whole request | Cleanup is required for every retained result. | |
| Exclude that candidate | Record cleanup failure in metadata and continue with other candidates. | yes |
| Fallback to deterministic cleanup | Use local text cleanup only for that candidate, mark it as fallback. | |

**User's choice:** Exclude that candidate
**Notes:** Individual cleanup failures should not discard other usable evidence.

### If the entire cleanup model is unavailable or misconfigured, what should happen?

| Option | Description | Selected |
|--------|-------------|----------|
| Fail clearly | Do not return uncleaned crawl results. | yes |
| Deterministic cleanup fallback | Return locally cleaned text with metadata saying model cleanup was unavailable. | |
| Search-only fallback | Return ranked search snippets without crawl evidence. | |

**User's choice:** Fail clearly
**Notes:** Phase 3's promise is clean crawled evidence, so global cleanup unavailability is a real failure.

### If every crawl fails or every candidate is filtered out, what should the tool return?

| Option | Description | Selected |
|--------|-------------|----------|
| Empty success | `status: "empty"` with zero results and full failure/filter metadata. | yes |
| Typed failure | Throw or return an error because no usable evidence exists. | |
| Search-only fallback | Return reranked search results without crawl evidence. | |

**User's choice:** Empty success
**Notes:** A completed pipeline can validly find no usable clean evidence.

---

## Cleanup Strictness

### How aggressively should noise reduction filter candidates?

| Option | Description | Selected |
|--------|-------------|----------|
| Strict evidence quality | Only retain pages with clear query-relevant evidence; filter boilerplate-heavy, duplicate, unsafe, irrelevant, and low-information pages. | |
| Permissive relevance | Retain mostly relevant pages even if the excerpt is thin; rely on metadata to expose weakness. | |
| Balanced | Filter obvious junk and unsafe/duplicate content, but keep thin pages when they are from authoritative sources. | yes |

**User's choice:** Balanced
**Notes:** Avoid junk without discarding short source-of-record pages.

### How should duplicate or near-duplicate pages be handled?

| Option | Description | Selected |
|--------|-------------|----------|
| Keep best only | Retain the highest-ranked duplicate and list the rest as filtered duplicates. | |
| Keep official/source-of-record | Prefer official/source-of-record duplicate even if it ranked lower. | yes |
| Keep both if excerpts differ | Retain duplicates when cleaned evidence excerpts provide distinct useful facts. | |

**User's choice:** Keep official/source-of-record
**Notes:** Source quality should beat small ranking differences for duplicate evidence.

### How should safety-sensitive or access-restricted pages be handled?

| Option | Description | Selected |
|--------|-------------|----------|
| Filter and explain | Remove unsafe, paywalled, CAPTCHA-blocked, auth-required, or access-restricted pages and record the reason. | yes |
| Keep metadata only | Do not return evidence, but include title/URL and restriction status in metadata. | |
| Fail the request | Treat access restriction as an error. | |

**User's choice:** Filter and explain
**Notes:** Preserve the privacy/safety boundary.

### Should cleanup reasons be visible by default?

| Option | Description | Selected |
|--------|-------------|----------|
| Debug metadata only | Normal results stay clean; filter reasons appear only when debug metadata is enabled. | |
| Always in metadata | Every response includes filtered/rejected candidates and reasons. | |
| Summary always, details debug-only | Include filtered counts/reason categories always; detailed candidate-level reasons only in debug. | yes |

**User's choice:** Summary always, details debug-only
**Notes:** Normal responses show what happened without carrying every rejected candidate trace.

---

## the agent's Discretion

- The agent may choose module boundaries, exact schema field names, crawl4ai wrapper shape, excerpt generation mechanics, retry classification, timeout defaults, and test fixture structure.

## Deferred Ideas

- Add a separate MCP tool that accepts a URL and returns cleaned crawled content. This is a follow-up capability, not the selected Phase 3 MVP story.
