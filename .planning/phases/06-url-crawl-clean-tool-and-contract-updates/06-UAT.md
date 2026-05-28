---
status: complete
phase: 06-url-crawl-clean-tool-and-contract-updates
source:
  - 06-01-SUMMARY.md
  - 06-02-SUMMARY.md
  - 06-03-SUMMARY.md
started: 2026-05-28T11:27:25Z
updated: 2026-05-28T11:43:01Z
---

## Current Test

[testing complete]

## Tests

### 1. User flow: crawl a known URL
expected: |
  In your MCP client, call `crawl_url` with a known public HTTP or HTTPS URL.
  You should receive a completed tool result for that same source URL with cleaned page text when the page has usable body content, plus visible crawl and cleanup metadata.
  This should let you inspect the known source directly without first running a search.
result: pass

### 2. Technical check: invalid URLs fail safely
expected: |
  Calling `crawl_url` with an unsupported, malformed, credentialed, local, private, or internal URL should return a typed validation error.
  The client-facing error should be safe to show and should not expose raw internal details.
result: pass

### 3. Technical check: cleanup failures do not expose raw page text
expected: |
  If crawl succeeds but the URL cleanup model fails, `crawl_url` should return a typed cleanup error.
  It should not return raw crawled markdown, raw HTML, or uncleaned page text as a successful result.
result: pass

### 4. Technical check: progress, metadata, and logs are useful and safe
expected: |
  A successful `crawl_url` call should emit ordered URL progress stages from start through fetched, cleaned, and complete.
  Metadata should include source URL, title when available, crawl status, HTTP status, duration, attempts, cleanup status, filter summary, and counts.
  Logs should use a URL hash and should not include the raw URL or cleaned page text.
result: pass

### 5. Technical check: client contract surfaces document crawl_url
expected: |
  The contract tool, resources, prompts, and README should clearly distinguish `crawl_url` from `semantic_search` and `search`.
  They should state that `crawl_url` skips query generation, search, and rerank, and should expose the `url-cleanup` prompt contract and URL progress stages.
result: skipped
reason: "User requested to skip the rest of the tests."

### 6. Technical check: smoke harness can exercise crawl_url
expected: |
  The smoke harness should support `WEBSEARCH_SMOKE_TOOL=crawl_url` and `WEBSEARCH_SMOKE_URL`.
  Success output should report status, source URL, metadata counts, and `cleanedTextLength` instead of printing full cleaned page text.
  Typed-error smoke output should include stable error fields.
result: skipped
reason: "User requested to skip the rest of the tests."

### 7. Coverage check: Phase 6 user story outcome
expected: |
  The shipped behavior should satisfy the Phase 6 outcome: a local MCP agent client can inspect a known source without running search first.
  The direct URL path should return cleaned mostly full page text with transparent metadata, while preserving the non-proxy/no-bypass safety boundary.
result: skipped
reason: "User requested to skip the rest of the tests."

## Summary

total: 7
passed: 4
issues: 0
pending: 0
skipped: 3
blocked: 0

## Gaps

[none yet]
