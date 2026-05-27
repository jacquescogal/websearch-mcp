---
phase: 01-mcp-runtime-foundation
phase_number: 01
phase_name: "MCP Runtime Foundation"
secured_at: 2026-05-27T09:28:37Z
asvs_level: 1
block_on: high severity threats
register_authored_at_plan_time: true
threats_total: 10
threats_closed: 10
threats_open: 0
unregistered_flags: 0
status: secured
---

# Phase 01 Security Verification

## Scope

This audit verifies only the Phase 01 plan-time threat register and the threat flags declared by the Phase 01 summaries. It does not scan for unrelated new vulnerabilities.

## Threat Verification

| Threat ID | Category | Component | Disposition | Status | Evidence |
|-----------|----------|-----------|-------------|--------|----------|
| T-01-01 | Spoofing / Elevation of Privilege | `src/http.ts` `/mcp` | mitigate | CLOSED | `src/http.ts:21` applies `validateLocalMcpRequest` before `/mcp` handling; `src/http.ts:72-90` validates Host and Origin against configured allowlists; `test/http.test.ts:31-56` asserts unexpected Host and Origin return `403`. |
| T-01-02 | Tampering | `src/mcp/tools/search.ts` | mitigate | CLOSED | `src/mcp/tools/search.ts:36-44` uses Zod to trim and require non-empty `query`, integer `n`, min `1`, configured max, and default count; `test/search-tool.test.ts:16-37` covers blank query, trim/default/max rejection, and hard cap. |
| T-01-03 | Denial of Service | `src/mcp/progress.ts` | mitigate | CLOSED | `src/mcp/progress.ts:16-31` returns without sending when no progress token exists and sends one `SEARCH_START` notification when present; `src/mcp/tools/search.ts:74-76` calls it once before deterministic processing; `test/search-tool.test.ts:55-88` verifies both paths. |
| T-01-04 | Information Disclosure | `src/config.ts` and package scaffold | mitigate | CLOSED | `src/config.ts:18-55` reads only Phase 1 `WEBSEARCH_MCP_*`, result-limit, Host, and Origin env vars; grep evidence found OpenAI/SearXNG/crawl names only in `.env.example` future placeholders and README exclusions, not runtime source. |
| T-01-SC | Tampering | npm installs | mitigate | CLOSED | `01-RESEARCH.md:123-139` approves the Phase 1 package set and flags `vitest` as SUS; `package.json:18-28` and the root of `package-lock.json` contain only the approved direct dependencies/devDependencies; lock inspection found `hasVitest: false`. |
| T-01-05 | Spoofing / Elevation of Privilege | `docker-compose.yml` ports | mitigate | CLOSED | `docker-compose.yml:12-13` binds published host access to `${WEBSEARCH_BIND_HOST:-127.0.0.1}`; `README.md:19` documents host localhost publication and Compose service-name access; `docker compose config` normalized `host_ip: 127.0.0.1`. |
| T-01-06 | Information Disclosure | `.env.example` | mitigate | CLOSED | `.env.example:21-26` documents future OpenAI variable names with empty values and no real secret; `README.md:93` states future values are not required for Phase 1 startup or smoke verification. |
| T-01-07 | Repudiation | `README.md` verification path | mitigate | CLOSED | `README.md:14-30` provides Docker startup and deterministic health check with expected JSON; `README.md:62-67` provides the MCP smoke command and observable `SEARCH_START`/structured-output checks. |
| T-01-08 | Denial of Service | Dockerized smoke path | mitigate | CLOSED | `scripts/smoke-mcp.ts:24-39` performs one deterministic `search` call with `n: 2` and asserts observed `SEARCH_START`; `src/mcp/tools/search.ts:47-58` builds local deterministic results with `upstream: "none"` and no crawl/model fan-out. |
| T-01-SC-Docker | Tampering | npm installs in Docker build | mitigate | CLOSED | `Dockerfile:5-6` and `Dockerfile:22-23` install from committed `package-lock.json` with `npm ci`; `package-lock.json` root dependency block matches the approved direct dependency set from `01-RESEARCH.md:84-95`. |

## Unregistered Flags

None. `01-01-SUMMARY.md` and `01-02-SUMMARY.md` both state that their threat flags were already covered by the plan threat model.

## Accepted Risks

None.

## Open Threats

None.

## Audit Trail

| Date | Action | Result |
|------|--------|--------|
| 2026-05-27 | Loaded required phase artifacts, implementation files, project instructions, and GSD secure-phase workflow context. | Complete |
| 2026-05-27 | Verified `npm test`. | Passed: 11 tests, 0 failures. |
| 2026-05-27 | Verified `docker compose config`. | Passed: host publication normalized to `host_ip: 127.0.0.1`. |
| 2026-05-27 | Verified forbidden implementation terms for Phase 1 scope. | Matches were limited to `.env.example` future placeholders and README exclusions; no runtime source requires OpenAI, SearXNG, crawl4ai, stdio, legacy SSE, or Vitest. |
| 2026-05-27 | Verified package allowlist against `01-RESEARCH.md`, `package.json`, and `package-lock.json`. | Closed: approved direct package set only; `vitest` absent from lockfile. |
