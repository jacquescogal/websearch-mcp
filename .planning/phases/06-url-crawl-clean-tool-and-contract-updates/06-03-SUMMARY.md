# Plan 06-03 Summary: Contract, Docs, and Smoke Coverage

## Outcome

Updated the client-facing contract, resources, prompts, README, and smoke diagnostics for `crawl_url`.

## Changes

- Updated the contract tool to list `search`, `semantic_search`, `crawl_url`, and `contract`.
- Added `crawl_url` tool-choice guidance with query generation, search, and rerank explicitly skipped.
- Extended progress resources with `CRAWL_URL_START`, `CRAWL_URL_FETCHED`, `CRAWL_URL_CLEANED`, `CRAWL_URL_COMPLETE`, and `CRAWL_URL_FAILED`.
- Added `websearch://prompts/url-cleanup` and the `url-cleanup` MCP prompt contract.
- Updated README with a tool decision table, `crawl_url` response/error/progress docs, URL cleanup prompt docs, and non-proxy/no-bypass safety language.
- Extended the smoke harness with `WEBSEARCH_SMOKE_TOOL=crawl_url`, `WEBSEARCH_SMOKE_URL`, typed-error handling, and `cleanedTextLength` output instead of raw cleaned page text.
- Updated contract/resource/prompt/smoke tests for URL crawl-clean discoverability.

## Verification

- `node --import tsx --test test/mcp-contract-tool.test.ts test/mcp-resources.test.ts test/mcp-prompts.test.ts test/smoke-diagnostics.test.ts test/crawl-url-tool.test.ts` passed.
- `npm test` passed with 127 tests.
- `npm run typecheck` passed.
- `npm run build` passed.

## Commits

- `de2fb67 docs(06-03): expose crawl_url contract guidance`
