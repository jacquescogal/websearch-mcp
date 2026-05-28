---
phase: 04
slug: mcp-contract-resources-observability-and-verification
status: verified
threats_open: 0
asvs_level: 1
created: 2026-05-28T08:28:21Z
register_authored_at_plan_time: true
---

# Phase 04 - Security

Per-phase security contract for the MCP v1 search contract, progress tokens, resources, prompts, structured errors, lifecycle logs, contract discovery, and verification tooling.

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| MCP progress channel | Progress notifications stream stage and aggregate count metadata before final tool output. | Stage enum, status, counts, typed failure metadata |
| MCP JSON-RPC/tool error channel | Pipeline execution failures cross from internal exceptions into client-visible tool results. | Stable error code, stage, retryable flag, safe message |
| Search response schema | The v1 structured response becomes a client integration contract. | Search result and metadata JSON |
| MCP resources | Static resources expose progress and prompt contracts to MCP clients. | JSON contract payloads |
| MCP prompts | Prompt registration exposes active model instructions for client inspection. | Developer instructions, schema notes, reason codes |
| Structured logs | Internal request lifecycle data is emitted to local stdout/stderr. | Request ID, query hash, timings, counts, typed error data |
| Smoke client | Verification client exercises real MCP behavior and typed error paths. | Tool, resource, prompt, progress, and error payloads |
| Documentation | README becomes the operator-facing v1 contract for local MCP clients. | Safety boundary and integration guidance |

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-04-01 | Information Disclosure | error mapper | mitigate | `toMcpSearchError` maps internal failures to stable `safeMessage`, `errorCode`, `stage`, and `retryable` fields; tests assert raw provider messages, URLs, and API-key text are absent. | closed |
| T-04-02 | Information Disclosure | progress metadata | mitigate | `createSearchProgressReporter` emits only fixed stages, aggregate counts, status, and typed failure metadata; no raw query, content, excerpts, API keys, or upstream provider text. | closed |
| T-04-03 | Tampering | response schema | mitigate | `searchOutputSchema` is registered as the tool output schema and contract tests cover successful, partial, empty, and error-shaped responses. | closed |
| T-04-04 | Repudiation | progress lifecycle | mitigate | `ProgressStage` defines the fixed lifecycle, including final `SEARCH_COMPLETE` and `SEARCH_FAILED`; tests verify ordered progress and failure progress. | closed |
| T-04-05 | Denial of Service | progress emission | mitigate | Progress is limited to major stage transitions with a fixed total of six, avoiding per-page or per-candidate fan-out. | closed |
| T-04-06 | Tampering | prompt resources | mitigate | Resource and prompt payloads are built from active `src/prompts/*` modules and schema reason-code modules; tests assert active source strings and reason codes. | closed |
| T-04-07 | Information Disclosure | prompt resources | mitigate | Prompt/resources expose developer instructions, schema notes, env var names, reason codes, and safety notes only; scans confirm API keys, raw queries, crawled content, and logs are not exposed. | closed |
| T-04-08 | Spoofing | resource URIs | mitigate | Resource URIs use the static `websearch://` scheme and tests assert exact URI registration for progress, rerank, and cleanup resources. | closed |
| T-04-09 | Repudiation | progress resource | mitigate | `websearch://progress` documents the stable stage enum, total, metadata fields, and final success/failure tokens; resource tests verify `SEARCH_COMPLETE` and `SEARCH_FAILED`. | closed |
| T-04-10 | Elevation of Privilege | safety docs | mitigate | README, resources, prompts, and the contract tool state the service is not a proxy and does not bypass access controls; unsafe-framing scan reports only forbidden/boundary language. | closed |
| T-04-11 | Information Disclosure | structured logs | mitigate | `createSearchLifecycleLogger` hashes query text and logs explicit safe fields only; logging tests assert raw query, cleaned excerpt, secrets, and upstream messages are absent. | closed |
| T-04-12 | Repudiation | lifecycle logs | mitigate | Lifecycle logs include request ID, stage, status, duration, requested/returned/count fields, and typed error code for failures. | closed |
| T-04-13 | Tampering | smoke verification | mitigate | `scripts/smoke-mcp.ts` parses structured tool output, contract tool output, resources, prompts, progress events, and typed error payloads instead of relying on printed text. | closed |
| T-04-14 | Denial of Service | smoke/error modes | mitigate | Managed typed-error smoke starts one temporary local server with an intentionally broken SearXNG URL and performs one deterministic error call without requiring live external API success. | closed |
| T-04-15 | Information Disclosure | README/examples | mitigate | README examples use placeholders and explicit redaction/no-bypass wording; redaction scans show only expected env docs, fixtures, and debug-only source fields. | closed |

*Status: open / closed*
*Disposition: mitigate (implementation required) / accept (documented risk) / transfer (third-party)*

## Accepted Risks Log

No accepted risks.

## Verification Evidence

| Check | Result | Evidence |
|-------|--------|----------|
| Security enforcement | pass | `gsd-sdk query config-get workflow.security_enforcement --raw` returned `true`. |
| Plan-time threat register | pass | `04-01-PLAN.md`, `04-02-PLAN.md`, and `04-03-PLAN.md` contain parseable `<threat_model>` STRIDE registers. |
| Targeted Phase 04 tests | pass | `node --import tsx --test test/mcp-errors.test.ts test/search-tool.test.ts test/mcp-resources.test.ts test/mcp-prompts.test.ts test/mcp-logging.test.ts test/mcp-contract-tool.test.ts test/smoke-diagnostics.test.ts test/http.test.ts` passed 44/44. |
| Typecheck | pass | `npm run typecheck` passed. |
| Build | pass | `npm run build` passed. |
| Managed typed-error smoke | pass | `npm run smoke:mcp:typed-error` returned `SEARCH_BACKEND_ERROR` with `SEARCH_FAILED` progress and structured error content. |
| Raw content/key scan | pass | `rg -n "raw_markdown|markdownWithCitations|cleanedHtml|OPENAI_API_KEY|provider raw message|raw query|sk-|cleaned excerpt|crawled markdown|API key" src scripts test README.md .env.example` showed only env docs, fixtures, and debug-only/source-input fields. |
| Unsafe framing scan | pass | `rg -n "proxy|VPN|Tor|evad|bypass|CAPTCHA|paywall|circumvent" src scripts test README.md .env.example` showed only forbidden or boundary-language references. |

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
