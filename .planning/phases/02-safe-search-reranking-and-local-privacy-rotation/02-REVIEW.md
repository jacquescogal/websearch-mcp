---
phase: 02-safe-search-reranking-and-local-privacy-rotation
reviewed: 2026-05-27T13:25:19Z
depth: standard
files_reviewed: 15
files_reviewed_list:
  - searxng/settings.yml
  - src/config.ts
  - src/mcp/tools/search.ts
  - src/prompts/rerank.ts
  - src/search/pipeline.ts
  - src/search/privacy-rotation.ts
  - src/search/rerank-schema.ts
  - src/search/reranker.ts
  - src/search/searxng-client.ts
  - src/search/types.ts
  - test/http.test.ts
  - test/privacy-rotation.test.ts
  - test/reranker.test.ts
  - test/search-tool.test.ts
  - test/searxng-client.test.ts
findings:
  critical: 0
  warning: 3
  info: 0
  total: 3
status: issues_found
---

# Phase 02: Code Review Report

**Reviewed:** 2026-05-27T13:25:19Z
**Depth:** standard
**Files Reviewed:** 15
**Status:** issues_found

## Summary

Reviewed the safe-search, reranking, privacy-rotation, SearXNG client, MCP tool, and related tests. TypeScript typecheck and the existing test suite pass, but the implementation still has correctness gaps around configured rerank breadth, rerank decision integrity, and SearXNG result normalization.

## Narrative Findings (AI reviewer)

### WR-01: Configured rerank candidate limits above `maxResults` are ignored

**Classification:** WARNING
**File:** `src/search/pipeline.ts:40`
**Issue:** `WEBSEARCH_RERANK_CANDIDATES` is validated and tested as allowing values above `WEBSEARCH_MAX_RESULTS`, but the pipeline computes `candidateLimit` from `Math.max(input.n, config.maxResults)` and then caps it with `config.rerankCandidateLimit`. Because `input.n` is already bounded by `maxResults`, any configured rerank candidate limit above `maxResults` can never increase the SearXNG request size. For example, `WEBSEARCH_MAX_RESULTS=20` and `WEBSEARCH_RERANK_CANDIDATES=25` still requests only 20 candidates, silently defeating the configuration.
**Fix:**
```ts
const cappedLimit = config.rerankCandidateLimit;
```
Add a regression test that sets `WEBSEARCH_RERANK_CANDIDATES` above `WEBSEARCH_MAX_RESULTS` and asserts that `searchSearxng` receives that higher limit.

### WR-02: Rerank validation accepts omitted candidate IDs

**Classification:** WARNING
**File:** `src/search/reranker.ts:134`
**Issue:** The rerank prompt requires the model to account for every provided candidate in either `selected` or `rejected`, but `validateRankingDecision` only rejects unknown IDs, duplicate IDs, rank gaps, and selected/rejected overlap. If the model omits candidates entirely, the code treats the response as valid, returns incomplete rejection metadata, and may under-return search results without surfacing a model contract violation.
**Fix:**
```ts
for (const candidateId of knownIds) {
  if (!selectedIds.has(candidateId) && !rejectedIds.has(candidateId)) {
    throw new RerankInvariantError(`candidate ID was omitted from rerank decision: ${candidateId}`);
  }
}
```
Add a test where the fake model returns neither `selected` nor `rejected` for one supplied candidate and assert that reranking fails with `RerankInvariantError`.

### WR-03: Invalid early SearXNG rows can under-fill otherwise valid candidate results

**Classification:** WARNING
**File:** `src/search/searxng-client.ts:67`
**Issue:** The client slices raw SearXNG rows before normalization and filtering. If any of the first `options.limit` rows are missing a string `title` or `url`, they are filtered out, but valid rows later in the upstream response are never considered. That can return fewer candidates than requested even when SearXNG supplied enough valid results after malformed or unsupported entries.
**Fix:**
```ts
const candidates: SearchCandidate[] = [];

for (const [index, result] of body.results.entries()) {
  const candidate = normalizeResult(result as SearxngResult, index + 1);
  if (candidate) {
    candidates.push(candidate);
  }
  if (candidates.length >= options.limit) {
    break;
  }
}

return candidates;
```
Add a test with invalid rows before valid rows and assert that the client still returns up to the requested valid candidate limit.

---

_Reviewed: 2026-05-27T13:25:19Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
