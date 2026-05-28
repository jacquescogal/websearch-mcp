# Plan 06-01 Summary: URL Validation and Crawl Core

## Outcome

Implemented the URL validation and isolated crawl core for the upcoming `crawl_url` tool.

## Changes

- Added `validateCrawlUrl` and `UrlValidationError` in `src/search/url-validation.ts`.
- Added public HTTP(S)-only validation that rejects malformed, credentialed, local, private, link-local, and single-label internal hostnames.
- Added URL crawl response/progress/count types in `src/search/types.ts`.
- Added `createUrlCrawlPipeline` in `src/search/url-crawl.ts`.
- Kept URL crawling independent from SearXNG search and reranking.
- Added one-attempt retry behavior for transient crawl failures.
- Hardened crawl4ai response parsing so a successful response with no markdown or cleaned HTML is treated as `invalid_response`.
- Added focused tests for URL validation, URL crawl behavior, retry metadata, independence from search/rerank, and empty crawl4ai response handling.

## Verification

- `node --import tsx --test test/url-validation.test.ts test/url-crawl.test.ts test/crawl4ai-client.test.ts` passed.
- `npm run typecheck` passed.
- `npm run build` passed.

## Commits

- `7f02b14 feat(06-01): add crawl URL validation`
- `34de170 feat(06-01): add isolated URL crawl core`
- `e6afdf5 fix(06-01): reject empty crawl4ai responses`
- `df12898 fix(06-01): tighten URL crawl typing`
