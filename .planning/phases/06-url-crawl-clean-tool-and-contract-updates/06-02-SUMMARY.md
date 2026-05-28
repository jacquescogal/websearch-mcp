# Plan 06-02 Summary: crawl_url Tool

## Outcome

Exposed the direct URL crawl-clean flow as the MCP-facing `crawl_url` tool.

## Changes

- Added URL-specific cleanup schema, prompt, OpenAI cleanup path, and tests.
- Composed URL validation, crawl, cleanup, response states, and metadata in `createUrlCrawlPipeline`.
- Added `cleanedText` success output and avoided raw markdown fallback on cleanup failures.
- Added `crawl_url` MCP input/output schemas and registered the tool with the server.
- Added URL-specific typed errors for validation, crawl backend, cleanup config, cleanup model, and cleanup output failures.
- Added ordered URL progress stages: `CRAWL_URL_START`, `CRAWL_URL_FETCHED`, `CRAWL_URL_CLEANED`, `CRAWL_URL_COMPLETE`, `CRAWL_URL_FAILED`.
- Added URL-hash lifecycle logging that omits raw URLs, raw crawled text, and cleaned text.

## Verification

- `node --import tsx --test test/url-cleanup.test.ts test/url-crawl.test.ts test/crawl-url-tool.test.ts test/mcp-errors.test.ts test/mcp-logging.test.ts` passed.
- `npm run typecheck` passed.
- `npm run build` passed.

## Commits

- `083c9ed feat(06-02): add URL cleanup model path`
- `3a13053 feat(06-02): compose URL crawl cleanup responses`
- `c107164 feat(06-02): expose crawl_url MCP tool`
