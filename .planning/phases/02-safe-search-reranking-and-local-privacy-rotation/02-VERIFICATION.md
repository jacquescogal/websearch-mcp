---
phase: 02-safe-search-reranking-and-local-privacy-rotation
verified: 2026-05-27T14:02:50Z
status: human_needed
score: 21/21 must-haves verified
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 21/21
  gaps_closed: []
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Inspect 2-3 live MCP search responses for relevance and low-noise quality, including at least one noisy or duplicate-prone query."
    expected: "Top selected results are useful evidence for the query, rejected metadata explains noisy candidates, selected crawl candidates match the retained ranking, and the response does not imply proxying or bypass behavior."
    why_human: "The verifier proved the live pipeline executes and returns reranked SearXNG evidence, but semantic relevance and low-noise acceptance require human judgment across representative real queries."
---

# Phase 2: Safe Search, Reranking, and Local Privacy Rotation Verification Report

**Phase Goal:** As a local MCP client, I want to run safe SearXNG searches with reranked candidates and local privacy rotation, so that I receive relevant low-noise web evidence while development stays predictable.
**Verified:** 2026-05-27T14:02:50Z
**Status:** human_needed
**Re-verification:** Yes - after fix commit `9ffdacf` (`fix(02): wire compose runtime env for reranking`).

## User Flow Coverage

User story: "As a local MCP client, I want to run safe SearXNG searches with reranked candidates and local privacy rotation, so that I receive relevant low-noise web evidence while development stays predictable."

| Step | Expected | Evidence | Status |
| --- | --- | --- | --- |
| Connect MCP client | Local MCP endpoint is reachable and lists the `search` tool. | `npm run smoke:mcp` connected to `http://127.0.0.1:3000/mcp` and listed `search`; `/healthz` returned healthy. | VERIFIED |
| Call search | MCP `search` validates input, emits `SEARCH_START`, and delegates to the pipeline. | `src/mcp/tools/search.ts:12-57`; live smoke observed `SEARCH_START` and returned `structuredContent`. | VERIFIED |
| Safe SearXNG search | Runtime requests use local SearXNG with JSON output and strict safe search. | `src/search/searxng-client.ts:28-32`; in-network SearXNG JSON fetch returned 24 results; `searxng/settings.yml:15-19` keeps `safe_search: 2` and `json`. | VERIFIED |
| Rerank candidates | SearXNG candidates are reranked through OpenAI before results or crawl candidates are assembled. | `src/search/pipeline.ts:44-60`; `src/search/reranker.ts:51-87`; live smoke returned `meta.reranking.status: ranked`, model `gpt-5.4-mini`, selected and rejected metadata. | VERIFIED |
| Apply local privacy rotation | Pipeline obtains local rotation state and consumes rate-limit budget before outbound search; SearXNG receives rotated local headers. | `src/search/pipeline.ts:36-44`; `src/search/privacy-rotation.ts:25-95`; `src/search/searxng-client.ts:104-117`. | VERIFIED |
| Outcome | Client receives relevant low-noise web evidence while development stays predictable. | Mechanics and one live representative query passed; final relevance/low-noise acceptance across multiple live queries remains human UAT. | HUMAN REQUIRED |

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Search requests call SearXNG with `safesearch=2` enforced by default. | VERIFIED | `searchSearxng` hard-sets `format=json` and `safesearch=2` at `src/search/searxng-client.ts:28-32`; downgrade scan found no lower-safe-search path. |
| 2 | `n` defaults to 5 and cannot exceed the configured maximum of 20. | VERIFIED | `src/mcp/tools/search.ts:12-24` validates/defaults `n`; `src/config.ts:23-25` and `src/config.ts:101-120` enforce the v1 cap. |
| 3 | Raw SearXNG results are reranked by the configured OpenAI model before crawl candidates are selected. | VERIFIED | Pipeline calls SearXNG, then `runRerank`, then builds results/crawl candidates from selected rankings at `src/search/pipeline.ts:44-60`; live smoke returned ranked OpenAI metadata. |
| 4 | Ranking output includes enough score or rationale metadata to debug ordering. | VERIFIED | Results include `score` and `rankReason`; `meta.reranking` includes selected/rejected details from `src/search/reranker.ts:92-101`; live smoke returned reasons/evidence. |
| 5 | Local privacy rotation resets or varies session identifiers, cookies, user agent selection, cache state, and timing within configured safety limits. | VERIFIED | `src/search/privacy-rotation.ts:30-55` builds generation/session/cookie/user-agent/cache/delay state; tests cover stability, rotation, and bounds. |
| 6 | MCP search requests query SearXNG instead of the deterministic stub. | VERIFIED | Runtime tool delegates to `createSearchPipeline` at `src/mcp/tools/search.ts:27-57`; runtime fallback scan found no deterministic path. |
| 7 | Every SearXNG request hard-forces `format=json` and `safesearch=2`. | VERIFIED | Request params are owned by the SearXNG client at `src/search/searxng-client.ts:28-32`, not caller input or env config. |
| 8 | Result-count behavior preserves default 5, custom values through max, and hard v1 cap 20. | VERIFIED | Config/schema source verified and `npm test` covers default, explicit `n`, above-max rejection, and `n=20`. |
| 9 | `WEBSEARCH_RERANK_CANDIDATES` cannot undercut `WEBSEARCH_MAX_RESULTS`. | VERIFIED | `src/config.ts:116-120` rejects under-capacity config; tests cover default, allowed, and rejected values. |
| 10 | Docker stack includes local SearXNG with JSON responses enabled. | VERIFIED | `docker-compose.yml:40-45` defines internal `searxng`; `searxng/settings.yml:15-19` enables JSON; `docker compose config --quiet` passed; in-network JSON fetch returned results. |
| 11 | No client input, env var, or helper can downgrade safe search below strict mode. | VERIFIED | No `WEBSEARCH_SEARXNG_SAFESEARCH` config or input path exists; downgrade scan passed. |
| 12 | Raw candidates are reranked before any crawl candidate set is produced. | VERIFIED | `crawlCandidates` are built from selected reranker output after `runRerank` at `src/search/pipeline.ts:49-60`. |
| 13 | Runtime reranking uses official `openai` SDK Responses API with Zod-backed Structured Outputs. | VERIFIED | `src/search/reranker.ts:1-2` imports the official SDK and `zodTextFormat`; `responses.parse` is called at `src/search/reranker.ts:58-75`; `package.json` uses `openai@6.39.0`. |
| 14 | Missing OpenAI config, OpenAI errors, malformed outputs, and invariant failures fail clearly with no deterministic fallback. | VERIFIED | Config errors at `src/search/reranker.ts:105-112`, model errors at `src/search/reranker.ts:77-85`, invariant checks at `src/search/reranker.ts:134-170`; fallback scan passed. |
| 15 | Search responses include selected and rejected reranking metadata for debugging. | VERIFIED | Metadata assembled at `src/search/reranker.ts:92-101` and returned at `src/search/pipeline.ts:67-74`; live smoke showed selected and rejected metadata. |
| 16 | `crawlCandidates` contains only selected ranked candidate IDs and excludes rejected/outside-top candidates. | VERIFIED | `selected.slice(0, input.n)` drives `crawlCandidates` at `src/search/pipeline.ts:55-60`; live smoke returned crawl candidates matching the selected top two. |
| 17 | Local privacy state rotates on a fixed one-hour interval. | VERIFIED | `ROTATION_INTERVAL_MS = 60 * 60 * 1000` at `src/search/privacy-rotation.ts:6`; no env knob found. |
| 18 | Rotation affects generation/session IDs, cookie jar abstraction, user-agent profile, cache namespace, and bounded timing. | VERIFIED | `src/search/privacy-rotation.ts:47-55` returns all required fields; tests assert fields and bounds. |
| 19 | Implementation is local-first and does not implement or describe proxying/evasion/bypass behavior. | VERIFIED | README boundary language and unsafe-framing scan passed; no proxy/VPN/Tor/evasion implementation path found. |
| 20 | Configured local search rate limits are enforced before outbound SearXNG work, and rotation failure fails clearly before outbound work. | VERIFIED | Pipeline calls `privacyRotation.current()` and `localRateLimiter.consume()` before `runSearch` at `src/search/pipeline.ts:42-44`; tests assert no outbound search on these failures. |
| 21 | SearXNG requests use active local rotation state without changing hard-forced `safesearch=2`. | VERIFIED | Privacy headers/cookies at `src/search/searxng-client.ts:104-117`; strict params remain at `src/search/searxng-client.ts:28-32`; tests cover both together. |

**Score:** 21/21 must-haves verified

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `src/search/searxng-client.ts` | SearXNG HTTP client, normalization, strict safe search, rotated local headers | VERIFIED | Artifact verifier passed; wired from pipeline; data flows from live SearXNG JSON to normalized candidates. |
| `src/search/pipeline.ts` | Search, privacy, rate-limit, rerank, result/crawl-candidate orchestration | VERIFIED | Artifact verifier passed; wired from MCP tool; ordering enforces privacy/rate limit, search, rerank, then selected output. |
| `src/mcp/tools/search.ts` | Thin MCP search registration delegating to pipeline after progress | VERIFIED | Artifact verifier passed; live smoke observed `SEARCH_START` and structured response. |
| `searxng/settings.yml` | JSON-enabled local SearXNG settings with unsuitable engines removed | VERIFIED | `use_default_settings.engines.remove` removes `ahmia`, `torch`, and `radio browser`; JSON and safe search remain enabled. |
| `docker-compose.yml` | Local Docker stack wiring for Phase 2 runtime env | VERIFIED | `mcp-server` passes OpenAI, rerank, privacy, and rate-limit env vars at lines 15-22; `docker compose config --quiet` passed. |
| `test/docker-compose.test.ts` | Regression test for compose runtime env pass-through | VERIFIED | Test asserts active Phase 2 variables are present in compose. |
| `test/searxng-settings.test.ts` | Regression test for unsuitable engine removals | VERIFIED | Test asserts `ahmia`, `torch`, and `radio browser` are removed. |
| `src/search/rerank-schema.ts` | Zod Structured Outputs schema | VERIFIED | Artifact verifier passed; used by reranker through `zodTextFormat`. |
| `src/search/reranker.ts` | OpenAI Responses API reranker and invariant validation | VERIFIED | Artifact verifier passed; official SDK and structured output path verified. |
| `src/prompts/rerank.ts` | Developer instructions for bounded reranking | VERIFIED | Artifact verifier passed; wired into reranker instructions. |
| `src/search/privacy-rotation.ts` | Hourly local privacy rotation and limiter | VERIFIED | Artifact verifier passed; wired into pipeline and SearXNG headers. |
| `README.md` and `.env.example` | Active Phase 2 config and privacy boundary documentation | VERIFIED | Active OpenAI, rate-limit, and privacy env vars are documented; boundary text remains local-only. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `src/mcp/tools/search.ts` | `src/search/pipeline.ts` | `createSearchPipeline` default dependency | WIRED | SDK key-link verifier passed; source line `src/mcp/tools/search.ts:30`. |
| `src/search/pipeline.ts` | `src/search/searxng-client.ts` | Real SearXNG search call before rerank | WIRED | SDK key-link verifier passed; source lines `src/search/pipeline.ts:34-48`. |
| `docker-compose.yml` | `searxng/settings.yml` | Settings mount enabling JSON search | WIRED | SDK key-link verifier passed; source lines `docker-compose.yml:40-45`. |
| `src/search/pipeline.ts` | `src/search/reranker.ts` | `runRerank` after SearXNG normalization | WIRED | SDK key-link verifier passed; source lines `src/search/pipeline.ts:49-53`. |
| `src/search/reranker.ts` | `src/search/rerank-schema.ts` | `zodTextFormat` structured output | WIRED | SDK key-link verifier passed; source lines `src/search/reranker.ts:1-2`, `src/search/reranker.ts:66-68`. |
| `src/search/reranker.ts` | `src/prompts/rerank.ts` | Developer instructions | WIRED | SDK key-link verifier passed; source lines `src/search/reranker.ts:5`, `src/search/reranker.ts:60-64`. |
| `src/search/pipeline.ts` | `src/search/privacy-rotation.ts` | Current rotation state before search | WIRED | SDK key-link verifier passed; source lines `src/search/pipeline.ts:36-44`. |
| `src/search/searxng-client.ts` | `src/search/privacy-rotation.ts` | Privacy headers/cookies/cache/delay | WIRED | SDK key-link verifier passed; source lines `src/search/searxng-client.ts:37-43`, `src/search/searxng-client.ts:104-117`. |
| `.env.example` | `src/config.ts` | Active Phase 2 env vars | WIRED | SDK key-link verifier passed; env names match config parsing. |
| `docker-compose.yml` | `src/config.ts` | Active Phase 2 runtime env into container | WIRED | Compose lines 15-22 now pass `OPENAI_API_KEY`, `WEBSEARCH_OPENAI_RERANK_MODEL`, OpenAI timeout/output, rate-limit, and privacy vars into `mcp-server`; regression test covers this. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `src/mcp/tools/search.ts` | `input.query`, `input.n` | MCP tool schema and live client call | Yes, validated input flows into pipeline | FLOWING |
| `src/search/searxng-client.ts` | `SearchCandidate[]` | Native `fetch` to configured SearXNG `/search` | Yes, live in-network JSON fetch returned 24 results; smoke pipeline used 20 candidates | FLOWING |
| `src/search/reranker.ts` | `RerankResult` | OpenAI `responses.parse` with Zod output | Yes, live smoke returned ranked metadata from model `gpt-5.4-mini` | FLOWING |
| `src/search/pipeline.ts` | `results`, `crawlCandidates`, `meta.reranking` | SearXNG candidates plus reranker output | Yes, selected rankings drove result and crawl candidate assembly in smoke output | FLOWING |
| `src/search/privacy-rotation.ts` | `PrivacyRotationState` | Fixed hourly bucket plus runtime config | Yes, state flows to SearXNG headers/cookies/cache/timing before fetch | FLOWING |
| `docker-compose.yml` | Runtime env vars | Host env/defaults into `mcp-server` container | Yes, compose declares the active OpenAI/rerank/privacy/rate-limit vars and live MCP smoke succeeded through the containerized server | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Unit/integration tests | `npm test` | 44 tests passed, 0 failed | PASS |
| TypeScript type safety | `npm run typecheck` | Exit 0 | PASS |
| Build | `npm run build` | Exit 0 | PASS |
| Docker config | `docker compose config --quiet` | Exit 0 | PASS |
| Running stack health | `docker compose ps --format json`; `curl -fsS http://127.0.0.1:3000/healthz` | `mcp-server` running healthy; `/healthz` returned `{"service":"websearch-mcp","status":"healthy"}` | PASS |
| In-network SearXNG JSON | `docker compose exec -T searxng python - ... urllib.request.urlopen("http://127.0.0.1:8080/search?q=websearch+mcp&format=json&safesearch=2")` | Returned JSON with 24 results and expected response keys | PASS |
| MCP smoke client | `npm run smoke:mcp` | Connected to `/mcp`, listed `search`, observed `SEARCH_START`, returned 2 reranked SearXNG results, 2 selected `crawlCandidates`, and selected/rejected rerank metadata | PASS |
| Safe-search downgrade scan | `sh -c 'rg -n "safesearch.*[01]\|WEBSEARCH_SEARXNG_SAFESEARCH.*config\|safe.?search.*input" src test docker-compose.yml searxng/settings.yml README.md .env.example && exit 1 || exit 0'` | Exit 0, no matches | PASS |
| Runtime fallback scan | `sh -c 'rg -n "buildDeterministicResult\|deterministic-stub\|fallback\|original.?order" src && exit 1 || exit 0'` | Exit 0, no matches | PASS |
| Privacy interval knob scan | `sh -c 'rg -n "WEBSEARCH_PRIVACY_ROTATION_INTERVAL_MS\|ROTATION_INTERVAL" .env.example src/config.ts README.md && exit 1 || exit 0'` | Exit 0, no configurable interval knob | PASS |
| Unsafe framing scan | `sh -c 'rg -n "proxy\|VPN\|Tor\|evad\|bypass\|CAPTCHA\|paywall" src README.md .env.example \| grep -viE "not a proxy\|does not bypass\|do not bypass\|without bypass\|out of scope\|no proxy\|not implement\|forbid\|forbidden" && exit 1 || exit 0'` | Exit 0, only allowed boundary statements | PASS |

### Probe Execution

| Probe | Command | Result | Status |
| --- | --- | --- | --- |
| Conventional probes | `find scripts -path '*/tests/probe-*.sh' -type f` | No probe scripts found | SKIPPED |
| Phase-declared probes | `grep -R -n -E 'probe-[^[:space:]]+\\.sh\|scripts/.*/tests/probe-.*\\.sh' .planning/phases/02-safe-search-reranking-and-local-privacy-rotation/*-PLAN.md .planning/phases/02-safe-search-reranking-and-local-privacy-rotation/*-SUMMARY.md` | No declared probes found | SKIPPED |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| SRCH-01 | `02-01-PLAN.md` | Server queries SearXNG for web search results. | SATISFIED | `src/search/searxng-client.ts`, pipeline wiring, in-network SearXNG JSON fetch, and MCP smoke pass. |
| SRCH-02 | `02-01-PLAN.md` | Server enforces `safesearch=2` by default. | SATISFIED | Hard-forced client params, SearXNG settings, and downgrade scan. |
| SRCH-03 | `02-01-PLAN.md` | Server defaults to `n=5`. | SATISFIED | Schema/config source and tests pass. |
| SRCH-04 | `02-01-PLAN.md` | Server allows custom count up to configured maximum. | SATISFIED | Schema allows through configured max; smoke `n=2` returned count 2. |
| SRCH-05 | `02-01-PLAN.md` | Server rejects or clamps above max 20. | SATISFIED | Config/schema tests pass. |
| RANK-01 | `02-02-PLAN.md` | Server reranks raw results before scraping. | SATISFIED | Rerank occurs before `crawlCandidates`; live smoke returned ranked metadata. |
| RANK-02 | `02-02-PLAN.md` | Server uses configurable OpenAI model. | SATISFIED | `WEBSEARCH_OPENAI_RERANK_MODEL` flows through config/compose; live smoke metadata reported model `gpt-5.4-mini`. |
| RANK-03 | `02-02-PLAN.md` | Server returns ranking rationale or score metadata. | SATISFIED | Results include scores/reasons; `meta.reranking.selected` and `rejected` are returned. |
| RANK-04 | `02-02-PLAN.md` | Server avoids crawling outside reranked top set. | SATISFIED | `crawlCandidates` derive only from selected rankings; live smoke showed top two selected candidates only. |
| PRIV-01 | `02-03-PLAN.md` | Server supports local session identifier rotation. | SATISFIED | Hourly generation/session/cookie state implemented and passed into outbound headers. |
| PRIV-02 | `02-03-PLAN.md` | Server rotates/resets cookies, user agents, cache state, timing safely. | SATISFIED | Privacy state fields, config bounds, SearXNG integration, and tests verified. |
| PRIV-04 | `02-03-PLAN.md` | Server respects rate limits and fails clearly when rotation cannot complete. | SATISFIED | Pre-outbound limiter and rotation-failure no-fetch tests pass. |

No additional Phase 2 requirements were found in `.planning/REQUIREMENTS.md` outside the roadmap's Phase 2 mapping.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | ---: | --- | --- | --- |
| `src/search/pipeline.ts` | 40 | Configured rerank breadth above `WEBSEARCH_MAX_RESULTS` is not used (`Math.max(input.n, config.maxResults)` then `Math.min(..., rerankCandidateLimit)`). | WARNING | Does not block the Phase 2 default/max result contract or current UAT; a configured `WEBSEARCH_RERANK_CANDIDATES=25` still only requests 20 candidates. Existing warning retained. |
| `src/search/reranker.ts` | 134 | Rerank invariant validation does not require every candidate to appear in either selected or rejected arrays. | WARNING | Selected/rejected metadata exists, but stricter full-accounting behavior is not enforced. Existing warning retained. |
| `src/search/searxng-client.ts` | 67 | Raw rows are sliced before invalid rows are filtered. | WARNING | Malformed early SearXNG rows can under-fill candidates even if later rows are valid. Existing warning retained. |
| `src/http.ts` | 68 | `console.log` startup message | INFO | Intentional server startup logging, not a console-only implementation. |
| `src/search/searxng-client.ts` | 64 | `return []` when SearXNG omits `results` | INFO | Empty upstream result handling, not a stub; real fetch and parsing path verified. |
| `package-lock.json` | 1531 | `XXX` inside package integrity hash | INFO | False positive debt-marker scan; not a comment or implementation marker. |

No blocker debt markers (`TBD`, `FIXME`, `XXX` comments), runtime placeholders, safe-search downgrade paths, or deterministic/original-order fallback paths were found in Phase 2 source.

### Human Verification Required

### 1. Relevance And Low-Noise Acceptance

**Test:** Inspect 2-3 live MCP search responses, including at least one noisy or duplicate-prone query.
**Expected:** Top selected results are useful evidence for each query, rejected metadata explains noisy candidates, selected crawl candidates match retained ranked results, and output does not imply proxying or bypass behavior.
**Why human:** Automated and live smoke checks prove the pipeline works mechanically. The user-story outcome, "relevant low-noise web evidence," is a semantic quality judgment that needs human acceptance across representative queries.

### Gaps Summary

No blocking implementation gaps were found. The Phase 2 fix commit is verified in code: `docker-compose.yml` now passes active OpenAI/rerank/privacy/rate-limit env vars into `mcp-server`, `searxng/settings.yml` removes unsuitable default engines while preserving JSON and strict safe search, and both changes have regression tests. All roadmap and plan must-haves remain verified, artifact and key-link checks passed, automated tests passed, Docker config passed, and live MCP smoke succeeded.

Status remains `human_needed` only because final relevance/low-noise acceptance requires human review of multiple representative live query responses.

---

_Verified: 2026-05-27T14:02:50Z_
_Verifier: the agent (gsd-verifier)_
