---
phase: 03
slug: crawl-noise-reduction-and-result-assembly
status: verified
threats_open: 0
asvs_level: 1
created: 2026-05-28T08:17:53Z
register_authored_at_plan_time: true
---

# Phase 03 - Security

Per-phase security contract for crawl integration, cleanup/noise reduction, fallback result assembly, and clean MCP response metadata.

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| MCP server to crawl4ai | Server sends selected reranked URLs to the local crawl service. | Candidate URL/title/rank metadata |
| crawl4ai response to pipeline | External crawl output becomes cleanup input and optional debug material. | Crawled markdown, crawl status, HTTP metadata |
| Runtime env to crawl/cleanup config | Local env controls crawl endpoint, work bounds, OpenAI model, and caps. | Endpoint URLs, limits, model IDs, API key |
| Crawled content to OpenAI cleanup | Page text and metadata become model input. | Crawled text, query, candidate IDs, URLs |
| OpenAI cleanup output to result assembly | Model decisions control retained and filtered result membership. | Structured retained/filtered decisions |
| Debug metadata to MCP client | Larger cleaned content may be exposed only when explicitly enabled. | Debug-only crawled/cleaned snippets |
| Pipeline fallback control | The server decides whether to crawl more selected candidates after cleanup filtering. | Candidate IDs and cleanup outcomes |
| Result metadata to MCP client | Status, counts, and failure reasons drive client interpretation of evidence quality. | Search/crawl/cleanup counters and reason categories |
| Documentation to local operator | README and env examples define expected safety and failure behavior. | Operational/security guidance |

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-03-01 | Tampering | crawl4ai response normalizer | mitigate | `crawlWithCrawl4ai` returns the original selected `candidateId`, `url`, and `title`; `toPipelineResult` requires retained IDs to exist in selected reranked and crawled candidates. | closed |
| T-03-02 | Denial of Service | crawl execution | mitigate | `WEBSEARCH_CRAWL_TIMEOUT_MS`, `WEBSEARCH_CRAWL_CONCURRENCY`, and `WEBSEARCH_CRAWL_MAX_PAGES` are validated in config and enforced through `AbortSignal.timeout`, selected-pool slicing, and bounded workers. | closed |
| T-03-03 | Information Disclosure | crawl debug metadata | mitigate | Normal results contain only cleaned excerpts and metadata; full crawl markdown is omitted unless `WEBSEARCH_DEBUG_METADATA=true`, then capped by `WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS`. | closed |
| T-03-04 | Elevation of Privilege | restricted URLs | mitigate | Crawl restriction failures are classified as `restricted`; cleanup prompt and validation forbid retaining restricted candidates and do not bypass access controls. | closed |
| T-03-SC | Tampering | package/service supply chain | accept | No new npm crawl package was added; crawl4ai is consumed as the documented Docker service. | closed |
| T-03-05 | Tampering | cleanup model output | mitigate | Cleanup decisions are locally validated for known IDs, duplicates, retained/filtered overlap, excerpt caps, restricted retention, and citation URL preservation. | closed |
| T-03-06 | Information Disclosure | debug metadata | mitigate | Debug metadata is off by default, source fields are marked debug-only, and debug cleaned content is truncated before response assembly. | closed |
| T-03-07 | Elevation of Privilege | cleanup prompt | mitigate | Cleanup developer instructions forbid bypass/proxy/evasion framing and require filtering unsafe or restricted pages. | closed |
| T-03-08 | Denial of Service | cleanup model call | mitigate | Cleanup uses configured OpenAI timeout, zero SDK retries, max output tokens, excerpt caps, and debug caps. | closed |
| T-03-09 | Repudiation | filtered results | mitigate | Cleanup metadata always includes retained counts and filtered reason summaries; debug metadata can expose candidate-level filtered reasons when enabled. | closed |
| T-03-10 | Denial of Service | fallback crawling | mitigate | Fallback crawling stops at requested count, selected candidate exhaustion, or `WEBSEARCH_CRAWL_MAX_PAGES`. | closed |
| T-03-11 | Repudiation | partial/empty responses | mitigate | Responses include top-level `status` plus requested/returned/searched/reranked/crawl/retry/fallback/cleanup counts. | closed |
| T-03-12 | Tampering | fallback candidate selection | mitigate | Fallback only uses the selected reranked pool and result assembly requires retained IDs to match selected/crawled candidates. | closed |
| T-03-13 | Information Disclosure | docs/debug behavior | mitigate | README documents debug metadata as disabled by default and full text caps through `WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS`. | closed |
| T-03-14 | Elevation of Privilege | safety boundary docs | mitigate | README, MCP resources, and prompts frame restricted pages as filtered/failed and explicitly state the service is not a proxy or bypass tool. | closed |

*Status: open / closed*
*Disposition: mitigate (implementation required) / accept (documented risk) / transfer (third-party)*

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-03-01 | T-03-SC | crawl4ai remains a third-party Docker service dependency. Phase 03 did not add a new npm crawler package; the operational risk is documented and bounded to local Docker development. | Phase 03 plan | 2026-05-28 |

Accepted risks do not resurface in future audit runs.

## Verification Evidence

| Check | Result | Evidence |
|-------|--------|----------|
| Security enforcement | pass | `gsd-sdk query config-get workflow.security_enforcement --raw` returned `true`. |
| Plan-time threat register | pass | `03-01-PLAN.md`, `03-02-PLAN.md`, and `03-03-PLAN.md` contain parseable `<threat_model>` STRIDE registers. |
| Targeted security tests | pass | `node --import tsx --test test/search-pipeline-clean-results.test.ts test/cleanup.test.ts test/mcp-logging.test.ts test/mcp-errors.test.ts` passed 20/20. |
| Typecheck | pass | `npm run typecheck` passed. |
| Raw content/key scan | pass | `rg -n "raw_markdown|markdownWithCitations|cleanedHtml|OPENAI_API_KEY|provider raw message|raw query|sk-" src scripts test README.md .env.example` showed only env docs, tests, and debug-only source fields. |
| Unsafe framing scan | pass | `rg -n "proxy|VPN|Tor|evad|bypass|CAPTCHA|paywall|circumvent" src README.md .env.example` showed only forbidden/boundary framing. |

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-05-28 | 15 | 15 | 0 | Codex / gsd-secure-phase |

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-05-28
