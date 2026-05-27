---
status: partial
phase: 02-safe-search-reranking-and-local-privacy-rotation
source: [02-VERIFICATION.md]
started: 2026-05-27T13:42:56Z
updated: 2026-05-27T13:42:56Z
---

## Current Test

awaiting human testing

## Tests

### 1. Real MCP Search UAT

expected: The response contains SearXNG-backed results, reranking selected/rejected metadata, selected-only `crawlCandidates`, strict safe-search behavior, and clear failure if OpenAI config/calls fail.
result: pending

Run the Docker stack with `OPENAI_API_KEY` and `WEBSEARCH_OPENAI_RERANK_MODEL` set, connect an MCP client, and call `search` for a representative query.

### 2. Relevance And Low-Noise Review

expected: Top selected results are useful evidence, rejected metadata explains noisy candidates, and output does not imply proxying or bypass behavior.
result: pending

Inspect 2-3 real query responses, including a duplicate/noisy query.

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
