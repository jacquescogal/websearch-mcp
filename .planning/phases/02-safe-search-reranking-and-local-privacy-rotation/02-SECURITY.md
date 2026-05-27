---
phase: "02-safe-search-reranking-and-local-privacy-rotation"
phase_number: 2
phase_name: "Safe Search, Reranking, and Local Privacy Rotation"
audited: "2026-05-27T14:25:26Z"
status: "secured"
asvs_level: 1
block_on: "high"
threats_total: 19
threats_closed: 19
threats_open: 0
register_authored_at_plan_time: true
---

# Phase 02 Security Report

Plan-time threat mitigation audit for Phase 02. Scope was limited to threats declared in the three Phase 02 `<threat_model>` blocks. Implementation files were read-only for this audit; only this report was created.

## Summary

| Metric | Count |
|--------|-------|
| Plan threat rows | 19 |
| Closed | 19 |
| Open | 0 |
| Accepted risks documented | 3 |
| Transfers | 0 |
| Unregistered threat flags | 0 |

## Threat Register

| Plan | Threat ID | Category | Component | Disposition | Status | Evidence |
|------|-----------|----------|-----------|-------------|--------|----------|
| 02-01 | T-02-01 | Tampering | `src/search/searxng-client.ts` | mitigate | CLOSED | `src/search/searxng-client.ts:28` constructs `/search`; `src/search/searxng-client.ts:30` sets `format=json`; `src/search/searxng-client.ts:31` hard-sets `safesearch=2`; `test/searxng-client.test.ts:43` through `test/searxng-client.test.ts:49` inspect actual request params. |
| 02-01 | T-02-02 | Denial of Service | `src/mcp/tools/search.ts` / `src/config.ts` | mitigate | CLOSED | `src/mcp/tools/search.ts:17` through `src/mcp/tools/search.ts:23` trims query, defaults `n`, and caps at config max; `src/config.ts:101` through `src/config.ts:120` enforces default/max/hard cap and rerank candidate capacity; tests cover default, `n=20`, and above-cap rejection. |
| 02-01 | T-02-03 | Spoofing / Tampering | `WEBSEARCH_SEARXNG_URL` | mitigate | CLOSED | Backend URL is parsed only from env config at `src/config.ts:52` through `src/config.ts:55`; `src/config.ts:211` through `src/config.ts:224` accepts only valid `http`/`https` URLs; MCP input schema exposes only `query` and `n` at `src/mcp/tools/search.ts:16` through `src/mcp/tools/search.ts:24`. |
| 02-01 | T-02-04 | Information Disclosure | SearXNG request logging | accept | CLOSED | Accepted risk documented below as `AR-02-01`. Verification scan found no query logging in the SearXNG/rerank pipeline; only generic startup/error logging appears in `src/index.ts` and `src/http.ts`. |
| 02-01 | T-02-05 | Elevation of Privilege | Docker SearXNG service | mitigate | CLOSED | `docker-compose.yml:25` through `docker-compose.yml:26` publish only the MCP server on loopback by default; `docker-compose.yml:40` through `docker-compose.yml:45` gives SearXNG only Compose-network `expose`, with no host `ports`. |
| 02-01 | T-02-SC | Tampering | npm/pip/cargo installs | accept | CLOSED | Accepted risk documented below as `AR-02-02`; Plan 02-01 declared no package-manager install task. |
| 02-02 | T-02-06 | Tampering | `src/prompts/rerank.ts` / query data | mitigate | CLOSED | Rerank policy is in developer instructions at `src/prompts/rerank.ts:1` through `src/prompts/rerank.ts:9`; query/candidates are serialized as input data at `src/search/reranker.ts:61` through `src/search/reranker.ts:65`; prompt requires only supplied IDs at `src/prompts/rerank.ts:5`. |
| 02-02 | T-02-07 | Tampering | `src/search/reranker.ts` | mitigate | CLOSED | Structured output is parsed at `src/search/reranker.ts:58` through `src/search/reranker.ts:76`; invariant checks reject unknown selected IDs, duplicate selected IDs, non-contiguous ranks, unknown rejected IDs, duplicate rejected IDs, and selected/rejected overlap at `src/search/reranker.ts:134` through `src/search/reranker.ts:170`; tests cover these cases. |
| 02-02 | T-02-08 | Information Disclosure | OpenAI SDK errors/logging | mitigate | CLOSED | Reranker wraps model failures at `src/search/reranker.ts:77` through `src/search/reranker.ts:84` and has no logger/console calls; `sanitizeError` only returns an error message or generic text at `src/search/reranker.ts:173` through `src/search/reranker.ts:178`; scan found no raw OpenAI payload, API key, snippet, or cookie logging in the reranker. |
| 02-02 | T-02-09 | Denial of Service | OpenAI rerank call | mitigate | CLOSED | `WEBSEARCH_RERANK_CANDIDATES` is parsed and validated at `src/config.ts:62` through `src/config.ts:65` and `src/config.ts:116` through `src/config.ts:120`; OpenAI timeout and max output tokens are parsed/validated at `src/config.ts:67` through `src/config.ts:75` and `src/config.ts:122` through `src/config.ts:126`; reranker passes timeout/signal/max tokens at `src/search/reranker.ts:54` and `src/search/reranker.ts:69` through `src/search/reranker.ts:73`. |
| 02-02 | T-02-10 | Repudiation | Ranking decisions | mitigate | CLOSED | Reranker returns selected/rejected metadata at `src/search/reranker.ts:92` through `src/search/reranker.ts:101`; pipeline includes reranking metadata in the structured response at `src/search/pipeline.ts:67` through `src/search/pipeline.ts:74`. |
| 02-02 | T-02-11 | Elevation of Privilege | Rerank prompt/output | mitigate | CLOSED | Prompt preserves `safesearch=2` at `src/prompts/rerank.ts:3` and forbids proxy/evasion/bypass/paywall/CAPTCHA/access-control framing at `src/prompts/rerank.ts:8`; unsafe-framing scan found only allowed boundary statements. |
| 02-02 | T-02-SC | Tampering | npm install `openai` | mitigate | CLOSED | Research package legitimacy audit approves `openai` with slopcheck OK at `.planning/phases/02-safe-search-reranking-and-local-privacy-rotation/02-RESEARCH.md:133` through `.planning/phases/02-safe-search-reranking-and-local-privacy-rotation/02-RESEARCH.md:145`; installed dependency is pinned at `package.json:21`. |
| 02-03 | T-02-12 | Tampering | `src/search/privacy-rotation.ts` | mitigate | CLOSED | Fixed interval constant is `ROTATION_INTERVAL_MS = 60 * 60 * 1000` at `src/search/privacy-rotation.ts:6`; bucket math uses that constant at `src/search/privacy-rotation.ts:25` through `src/search/privacy-rotation.ts:27`; scan found no `WEBSEARCH_PRIVACY_ROTATION_INTERVAL_MS` or equivalent config knob. |
| 02-03 | T-02-13 | Information Disclosure | Privacy state in MCP output/logs | mitigate | CLOSED | Privacy state is used before outbound search at `src/search/pipeline.ts:42` through `src/search/pipeline.ts:47`; response metadata at `src/search/pipeline.ts:62` through `src/search/pipeline.ts:74` contains only search and reranking metadata, not raw session/cookie IDs. |
| 02-03 | T-02-14 | Denial of Service | request timing and rate-limit controls | mitigate | CLOSED | Delay bounds and rate-limit config are enforced at `src/config.ts:128` through `src/config.ts:138`; rotation state validates delay/user-agent bounds at `src/search/privacy-rotation.ts:30` through `src/search/privacy-rotation.ts:45`; limiter validates and throws on exhaustion at `src/search/privacy-rotation.ts:76` through `src/search/privacy-rotation.ts:111`; no-fetch over-limit test is at `test/search-tool.test.ts:391` through `test/search-tool.test.ts:412`. |
| 02-03 | T-02-15 | Elevation of Privilege | README/source privacy language | mitigate | CLOSED | README boundary states the service is not a proxy and does not bypass access controls, paywalls, CAPTCHAs, or site restrictions at `README.md:5`; prompt forbidden framing is at `src/prompts/rerank.ts:8`; unsafe-framing scan returned only allowed boundary statements. |
| 02-03 | T-02-16 | Repudiation | rotation failure behavior | mitigate | CLOSED | Pipeline obtains rotation and consumes rate limit before outbound search at `src/search/pipeline.ts:42` through `src/search/pipeline.ts:44`; test proves rotation failure stops before fetch at `test/search-tool.test.ts:367` through `test/search-tool.test.ts:388`. |
| 02-03 | T-02-SC | Tampering | npm/pip/cargo installs | accept | CLOSED | Accepted risk documented below as `AR-02-03`; Plan 02-03 declared no package-manager install task. |

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-02-01 | 02-01 / T-02-04 | Phase 2 accepts deferring broad structured logging controls to Phase 4. Audit verified Phase 2 does not add raw-query logging in the search/rerank pipeline. | Plan-time threat register | 2026-05-27 |
| AR-02-02 | 02-01 / T-02-SC | Plan 02-01 added no package-manager install task, so supply-chain package-install risk is accepted as non-applicable for this plan row. | Plan-time threat register | 2026-05-27 |
| AR-02-03 | 02-03 / T-02-SC | Plan 02-03 added no package-manager install task, so supply-chain package-install risk is accepted as non-applicable for this plan row. | Plan-time threat register | 2026-05-27 |

## Threat Flags

| Flag | Source | Mapping | Status |
|------|--------|---------|--------|
| `threat_flag: outbound-request-state` | `02-03-SUMMARY.md` | Covered by T-02-13; raw privacy IDs are not returned in MCP output. | informational |
| `threat_flag: rate-limit-control` | `02-03-SUMMARY.md` | Covered by T-02-14; config validation and no-fetch rate-limit tests are present. | informational |

No unregistered flags were found.

## Commands Run

| Command | Result |
|---------|--------|
| `npm test` | PASS: 44/44 tests passed. |
| `npm run typecheck` | PASS: TypeScript completed with exit code 0. |
| `docker compose config --quiet` | PASS. |
| `sh -c 'rg -n "safesearch.*[01]\|WEBSEARCH_SEARXNG_SAFESEARCH.*config\|safe.?search.*input" src test docker-compose.yml searxng/settings.yml README.md .env.example && exit 1 || exit 0'` | PASS: no downgrade path found. |
| `sh -c 'rg -n "buildDeterministicResult\|deterministic-stub\|fallback\|original.?order" src && exit 1 || exit 0'` | PASS: no runtime fallback/original-order path found. |
| `sh -c 'rg -n "proxy\|VPN\|Tor\|evad\|bypass\|CAPTCHA\|paywall" src README.md .env.example \| grep -viE "not a proxy\|does not bypass\|do not bypass\|without bypass\|out of scope\|no proxy\|not implement\|forbid\|forbidden" && exit 1 || exit 0'` | PASS: no unsafe framing outside allowed boundary statements. |

## Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By | Notes |
|------------|---------------|--------|------|--------|-------|
| 2026-05-27T14:25:26Z | 19 | 19 | 0 | Codex security audit | Created initial Phase 02 security report from plan-time threat registers. |

## Sign-Off

- [x] All plan-time threats have a disposition.
- [x] Mitigations were verified in implementation, tests, or documentation as declared.
- [x] Accepted risks are documented in the accepted risks log.
- [x] `threats_open: 0` confirmed.

Approval: verified 2026-05-27T14:25:26Z.
