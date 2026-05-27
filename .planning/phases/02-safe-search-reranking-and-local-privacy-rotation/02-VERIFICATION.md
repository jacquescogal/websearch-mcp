---
phase: 02-safe-search-reranking-and-local-privacy-rotation
verified: 2026-05-27T13:39:49Z
status: human_needed
score: 21/21 must-haves verified
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 0/5
  gaps_closed:
    - "Phase 2 MVP-mode goal is now a valid user story."
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Run the Docker stack with OPENAI_API_KEY and WEBSEARCH_OPENAI_RERANK_MODEL set, then call the MCP search tool for a representative query."
    expected: "The client receives SearXNG-backed results with strict safe search, reranking metadata, selected crawl candidates, and no silent original-order fallback."
    why_human: "This crosses local SearXNG and external OpenAI runtime integration and should be confirmed with real credentials/services."
  - test: "Inspect 2-3 real query responses for relevance and low-noise ordering."
    expected: "Top selected results are useful evidence for the query, rejected metadata explains noisy candidates, and privacy behavior remains local-only."
    why_human: "Relevance quality and low-noise evidence are semantic judgments that unit tests and grep cannot fully prove."
---

# Phase 2: Safe Search, Reranking, and Local Privacy Rotation Verification Report

**Phase Goal:** As a local MCP client, I want to run safe SearXNG searches with reranked candidates and local privacy rotation, so that I receive relevant low-noise web evidence while development stays predictable.
**Verified:** 2026-05-27T13:39:49Z
**Status:** human_needed
**Re-verification:** Yes - previous MVP user-story format gap is closed; this run completed full code-level verification.

## User Flow Coverage

User story: "As a local MCP client, I want to run safe SearXNG searches with reranked candidates and local privacy rotation, so that I receive relevant low-noise web evidence while development stays predictable."

| Step | Expected | Evidence | Status |
| --- | --- | --- | --- |
| Call search | MCP `search` validates `query` and optional `n`, emits `SEARCH_START`, and delegates to pipeline. | `src/mcp/tools/search.ts:12-46`; `test/search-tool.test.ts` covers validation/progress/delegation. | VERIFIED |
| Safe SearXNG search | Runtime requests use local SearXNG with `format=json` and hard-forced `safesearch=2`. | `src/search/searxng-client.ts:28-32`; `test/searxng-client.test.ts` records actual request params. | VERIFIED |
| Rerank candidates | SearXNG candidates are reranked through OpenAI Responses API before results or crawl candidates are assembled. | `src/search/pipeline.ts:44-60`; `src/search/reranker.ts:51-87`; `src/search/rerank-schema.ts:11-28`. | VERIFIED |
| Apply local privacy rotation | Pipeline obtains hourly local state and consumes rate-limit budget before outbound search; SearXNG receives rotated local headers. | `src/search/pipeline.ts:36-44`; `src/search/privacy-rotation.ts:6-96`; `src/search/searxng-client.ts:104-117`. | VERIFIED |
| Outcome | Client receives relevant low-noise web evidence while development stays predictable. | Mechanics verified by tests and source; real relevance and external-service behavior need UAT. | HUMAN REQUIRED |

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Search requests call SearXNG with `safesearch=2` enforced by default. | VERIFIED | `searchSearxng` constructs `/search` with `format=json`, `safesearch=2`, and `pageno=1` at `src/search/searxng-client.ts:28-32`; source scan found no downgrade path. |
| 2 | `n` defaults to 5 and cannot exceed the configured maximum of 20. | VERIFIED | Schema defaults and max validation in `src/mcp/tools/search.ts:12-24`; hard max validation in `src/config.ts:23-25` and `src/config.ts:101-120`; tests pass. |
| 3 | Raw SearXNG results are reranked by the configured OpenAI model before crawl candidates are selected. | VERIFIED | Pipeline calls SearXNG before rerank and maps `crawlCandidates` only from selected rankings at `src/search/pipeline.ts:44-60`; model config is required at `src/search/reranker.ts:105-112`. |
| 4 | Ranking output includes enough score or rationale metadata to debug ordering. | VERIFIED | `SearchPipelineResult` includes `score` and `rankReason`; `RerankMetadata` includes selected and rejected metadata in `src/search/types.ts`; pipeline returns it at `src/search/pipeline.ts:67-74`. |
| 5 | Local privacy rotation resets or varies session identifiers, cookies, user agent selection, cache state, and timing within configured safety limits. | VERIFIED | `createRotationState` returns generation/session/cookie/user-agent/cache/delay state at `src/search/privacy-rotation.ts:30-55`; SearXNG applies headers/cookies at `src/search/searxng-client.ts:104-117`. |
| 6 | MCP search requests query SearXNG instead of the deterministic stub. | VERIFIED | Runtime tool delegates to `createSearchPipeline` at `src/mcp/tools/search.ts:27-46`; no runtime deterministic-stub references found. |
| 7 | Every SearXNG request hard-forces `format=json` and `safesearch=2`. | VERIFIED | Request params are set inside the client, not caller-controlled, at `src/search/searxng-client.ts:28-32`. |
| 8 | Result-count behavior preserves default 5, custom values through max, and hard v1 cap 20. | VERIFIED | Config and schema checks verified by `npm test` and source at `src/config.ts:23-25`, `src/config.ts:101-120`, and `src/mcp/tools/search.ts:12-24`. |
| 9 | `WEBSEARCH_RERANK_CANDIDATES` cannot undercut `WEBSEARCH_MAX_RESULTS`. | VERIFIED | Config rejects lower candidate cap at `src/config.ts:116-120`; tests cover default, allowed >= max, and rejection below max. |
| 10 | Docker stack includes local SearXNG with JSON responses enabled. | VERIFIED | `docker-compose.yml:32-37` defines internal `searxng`; `searxng/settings.yml:10-14` enables JSON; `docker compose config` passed. |
| 11 | No client input, env var, or helper can downgrade safe search below strict mode. | VERIFIED | No runtime config field for safe search; source scan for downgrade patterns passed. |
| 12 | Raw candidates are reranked before any crawl candidate set is produced. | VERIFIED | `crawlCandidates` are built after `runRerank` from selected ranking output at `src/search/pipeline.ts:49-60`. |
| 13 | Runtime reranking uses official `openai` SDK Responses API with Zod-backed Structured Outputs. | VERIFIED | `src/search/reranker.ts:1-2` imports official SDK and `zodTextFormat`; `responses.parse` is called at `src/search/reranker.ts:58-75`; `package.json` pins `openai@6.39.0`. |
| 14 | Missing OpenAI config, OpenAI errors, malformed outputs, and invariant failures fail clearly with no deterministic fallback. | VERIFIED | Config errors at `src/search/reranker.ts:105-112`; model errors wrapped at `src/search/reranker.ts:77-85`; invariant checks at `src/search/reranker.ts:134-170`; no runtime fallback scan hits. |
| 15 | Search responses include selected and rejected reranking metadata for debugging. | VERIFIED | Metadata assembly at `src/search/reranker.ts:92-101` and response return at `src/search/pipeline.ts:67-74`; tests assert both selected and rejected metadata. |
| 16 | `crawlCandidates` contains only selected ranked candidate IDs and excludes rejected/outside-top candidates. | VERIFIED | `selected.slice(0, input.n)` drives `crawlCandidates` at `src/search/pipeline.ts:55-60`; tests assert rejected IDs are excluded. |
| 17 | Local privacy state rotates on a fixed one-hour interval. | VERIFIED | Non-configurable `ROTATION_INTERVAL_MS = 60 * 60 * 1000` at `src/search/privacy-rotation.ts:6`; no interval env knob found. |
| 18 | Rotation affects generation/session IDs, cookie jar abstraction, user-agent profile, cache namespace, and bounded timing. | VERIFIED | `src/search/privacy-rotation.ts:47-55`; tests assert all fields and bounded delay. |
| 19 | Implementation is local-first and does not implement or describe proxying/evasion/bypass behavior. | VERIFIED | README boundary language at `README.md:3-5`; source/document unsafe-framing scan passed. |
| 20 | Configured local search rate limits are enforced before outbound SearXNG work, and rotation failure fails clearly before outbound work. | VERIFIED | Pipeline obtains privacy state and consumes limiter before fetch at `src/search/pipeline.ts:42-44`; tests assert no outbound search on rotation/rate-limit failure. |
| 21 | SearXNG requests use active local rotation state without changing hard-forced `safesearch=2`. | VERIFIED | Privacy headers at `src/search/searxng-client.ts:104-117`; strict params remain at `src/search/searxng-client.ts:28-32`; tests cover both together. |

**Score:** 21/21 must-haves verified

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `src/search/searxng-client.ts` | SearXNG HTTP client, normalization, strict safe search, rotated local headers | VERIFIED | Exists, substantive, wired from pipeline; artifact verifier passed. |
| `src/search/pipeline.ts` | Search, privacy, rate-limit, rerank, result/crawl-candidate orchestration | VERIFIED | Exists, substantive, wired from MCP tool; artifact verifier passed. |
| `src/mcp/tools/search.ts` | Thin MCP search registration delegating to pipeline after progress | VERIFIED | Exists, substantive, wired through MCP server path; artifact verifier passed. |
| `searxng/settings.yml` | JSON-enabled local SearXNG settings | VERIFIED | JSON format and safe search enabled. |
| `src/search/rerank-schema.ts` | Zod Structured Outputs schema | VERIFIED | Root object schema with selected/rejected arrays. |
| `src/search/reranker.ts` | OpenAI Responses API reranker and invariant validation | VERIFIED | Official SDK, `responses.parse`, config/model failure handling. |
| `src/prompts/rerank.ts` | Developer instructions for bounded reranking | VERIFIED | Preserves safe search and forbids unsafe framing. |
| `src/search/privacy-rotation.ts` | Hourly local privacy rotation and limiter | VERIFIED | Fixed interval, state fields, rate-limit errors. |
| `README.md` and `.env.example` | Active Phase 2 config and privacy boundary documentation | VERIFIED | Documents OpenAI setup, rate limits, local-only privacy, and not-a-proxy boundary. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `src/mcp/tools/search.ts` | `src/search/pipeline.ts` | `createSearchPipeline` default dependency | WIRED | SDK key-link verifier passed; source line `src/mcp/tools/search.ts:30`. |
| `src/search/pipeline.ts` | `src/search/searxng-client.ts` | `runSearch` before rerank | WIRED | Source lines `src/search/pipeline.ts:34-48`. |
| `docker-compose.yml` | `searxng/settings.yml` | settings mount | WIRED | `docker-compose.yml:32-37`; `docker compose config` passed. |
| `src/search/pipeline.ts` | `src/search/reranker.ts` | `runRerank` after SearXNG | WIRED | Source lines `src/search/pipeline.ts:49-53`. |
| `src/search/reranker.ts` | `src/search/rerank-schema.ts` | `zodTextFormat` | WIRED | Source lines `src/search/reranker.ts:1-2`, `src/search/reranker.ts:66-68`. |
| `src/search/reranker.ts` | `src/prompts/rerank.ts` | developer instructions | WIRED | Source lines `src/search/reranker.ts:5`, `src/search/reranker.ts:60-64`. |
| `src/search/pipeline.ts` | `src/search/privacy-rotation.ts` | current state before search | WIRED | Source lines `src/search/pipeline.ts:36-44`. |
| `src/search/searxng-client.ts` | `src/search/privacy-rotation.ts` | privacy headers/cookies/cache/delay | WIRED | Source lines `src/search/searxng-client.ts:37-43`, `src/search/searxng-client.ts:104-117`. |
| `.env.example` | `src/config.ts` | active Phase 2 env vars | WIRED | `.env.example:10-25`; `src/config.ts:52-95`. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `src/mcp/tools/search.ts` | `input.query`, `input.n` | MCP tool schema | Yes, validated input flows into pipeline | FLOWING |
| `src/search/searxng-client.ts` | `SearchCandidate[]` | Native `fetch` to configured SearXNG `/search` | Yes, response JSON is normalized into candidates | FLOWING |
| `src/search/reranker.ts` | `RerankResult` | OpenAI `responses.parse` with Zod output | Yes, selected/rejected metadata is parsed and validated | FLOWING |
| `src/search/pipeline.ts` | `results`, `crawlCandidates`, `meta.reranking` | SearXNG candidates plus reranker output | Yes, selected rankings drive result and crawl candidate assembly | FLOWING |
| `src/search/privacy-rotation.ts` | `PrivacyRotationState` | Fixed hourly bucket plus runtime config | Yes, state flows to SearXNG headers/cookies/cache/timing | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Unit/integration tests | `npm test` | 42 tests passed, 0 failed | PASS |
| TypeScript type safety | `npm run typecheck` | Exit 0 | PASS |
| Build | `npm run build` | Exit 0 | PASS |
| Docker config | `docker compose config` | Rendered `mcp-server` and internal `searxng` services | PASS |
| Safe-search downgrade scan | `sh -c 'rg -n "safesearch.*[01]\|WEBSEARCH_SEARXNG_SAFESEARCH.*config\|safe.?search.*input" src test && exit 1 || exit 0'` | Exit 0, no matches | PASS |
| Runtime fallback scan | `sh -c 'rg -n "buildDeterministicResult\|deterministic-stub\|fallback\|original.?order" src && exit 1 || exit 0'` | Exit 0, no matches | PASS |
| Privacy interval knob scan | `sh -c 'rg -n "WEBSEARCH_PRIVACY_ROTATION_INTERVAL_MS\|ROTATION_INTERVAL" .env.example src/config.ts README.md && exit 1 || exit 0'` | Exit 0, no configurable interval knob | PASS |
| Unsafe framing scan | `sh -c 'rg -n "proxy\|VPN\|Tor\|evad\|bypass\|CAPTCHA\|paywall" src README.md .env.example | grep -viE "not a proxy|does not bypass|do not bypass|without bypass|out of scope|no proxy|not implement|forbid|forbidden" && exit 1 || exit 0'` | Exit 0, only allowed boundary statements | PASS |

### Probe Execution

| Probe | Command | Result | Status |
| --- | --- | --- | --- |
| Conventional probes | `find scripts -path '*/tests/probe-*.sh' -type f` | No probe scripts found | SKIPPED |
| Phase-declared probes | `grep -R -n -E 'probe-[^[:space:]]+\\.sh|scripts/.*/tests/probe-.*\\.sh' ...` | No declared probes found | SKIPPED |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| SRCH-01 | `02-01-PLAN.md` | Server queries SearXNG for web search results. | SATISFIED | `src/search/searxng-client.ts`; pipeline wiring; tests pass. |
| SRCH-02 | `02-01-PLAN.md` | Server enforces `safesearch=2` by default. | SATISFIED | Hard-forced request param and downgrade scan. |
| SRCH-03 | `02-01-PLAN.md` | Server defaults to `n=5`. | SATISFIED | Schema/config tests pass. |
| SRCH-04 | `02-01-PLAN.md` | Server allows custom count up to configured maximum. | SATISFIED | Schema allows `n=20`; config cap verified. |
| SRCH-05 | `02-01-PLAN.md` | Server rejects or clamps above max 20. | SATISFIED | Schema/config rejection tests pass. |
| RANK-01 | `02-02-PLAN.md` | Server reranks raw results before scraping. | SATISFIED | Rerank occurs before `crawlCandidates`; no crawling in Phase 2. |
| RANK-02 | `02-02-PLAN.md` | Server uses configurable OpenAI model. | SATISFIED | `WEBSEARCH_OPENAI_RERANK_MODEL` required at rerank boundary. |
| RANK-03 | `02-02-PLAN.md` | Server returns ranking rationale or score metadata. | SATISFIED | `score`, `rankReason`, `selected`, and `rejected` metadata returned. |
| RANK-04 | `02-02-PLAN.md` | Server avoids crawling outside reranked top set. | SATISFIED | `crawlCandidates` from selected rankings only; Phase 3 performs actual crawling. |
| PRIV-01 | `02-03-PLAN.md` | Server supports local session identifier rotation. | SATISFIED | Hourly local generation/session/cookie state implemented. |
| PRIV-02 | `02-03-PLAN.md` | Server rotates/resets cookies, user agents, cache state, timing safely. | SATISFIED | State fields, config bounds, and SearXNG header integration verified. |
| PRIV-04 | `02-03-PLAN.md` | Server respects rate limits and fails clearly when rotation cannot complete. | SATISFIED | Pre-outbound limiter and rotation-failure no-fetch tests pass. |

No additional Phase 2 requirements were found in `.planning/REQUIREMENTS.md` outside the roadmap's Phase 2 list.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | ---: | --- | --- | --- |
| `src/search/pipeline.ts` | 40 | Configured rerank breadth above `WEBSEARCH_MAX_RESULTS` is not used (`Math.max(input.n, config.maxResults)` then `Math.min(..., rerankCandidateLimit)`). | WARNING | Does not block default/max result contract, but a configured `WEBSEARCH_RERANK_CANDIDATES=25` still only requests 20 candidates. Matches existing code-review warning WR-01. |
| `src/search/reranker.ts` | 134 | Rerank invariant validation does not reject candidates omitted from both selected and rejected arrays. | WARNING | Basic selected/rejected metadata exists, but stricter "account for every candidate" behavior is not enforced in code. Matches code-review warning WR-02. |
| `src/search/searxng-client.ts` | 67 | Raw rows are sliced before invalid rows are filtered. | WARNING | Malformed early SearXNG rows can under-fill candidates even if later rows are valid. Matches code-review warning WR-03. |
| `package-lock.json` | 1531 | `XXX` appears inside a package integrity hash. | INFO | False positive debt-marker scan; not a comment or implementation marker. |

No blocker debt markers (`TBD`, `FIXME`, `XXX` comments), runtime placeholders, or unsafe fallback paths were found in Phase 2 source.

### Human Verification Required

### 1. Real MCP Search UAT

**Test:** Run the Docker stack with `OPENAI_API_KEY` and `WEBSEARCH_OPENAI_RERANK_MODEL` set, connect an MCP client, and call `search` for a representative query.
**Expected:** The response contains SearXNG-backed results, reranking selected/rejected metadata, selected-only `crawlCandidates`, strict safe-search behavior, and clear failure if OpenAI config/calls fail.
**Why human:** Requires real local services and external OpenAI credentials; automated tests use fakes and do not exercise actual model quality.

### 2. Relevance And Low-Noise Review

**Test:** Inspect 2-3 real query responses, including a duplicate/noisy query.
**Expected:** Top selected results are useful evidence, rejected metadata explains noisy candidates, and output does not imply proxying or bypass behavior.
**Why human:** The MVP outcome is semantic relevance and low-noise evidence; code verifies mechanics, not whether live search/model choices are actually useful.

### Gaps Summary

No blocking gaps were found. The previous MVP-mode user-story blocker is resolved, all roadmap and plan must-haves are implemented and wired, and automated checks passed. Status is `human_needed` because MVP-mode external-service UAT and relevance-quality review remain necessary before the phase should be treated as fully accepted by a human.

---

_Verified: 2026-05-27T13:39:49Z_
_Verifier: the agent (gsd-verifier)_
