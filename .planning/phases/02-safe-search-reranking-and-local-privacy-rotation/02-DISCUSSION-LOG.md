# Phase 2: Safe Search, Reranking, and Local Privacy Rotation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-27
**Phase:** 2-Safe Search, Reranking, and Local Privacy Rotation
**Areas discussed:** Safe-search enforcement, Reranking visibility, OpenAI failure behavior, Local privacy rotation shape

---

## Safe-Search Enforcement

| Option | Description | Selected |
|--------|-------------|----------|
| Hard-forced | Always send `safesearch=2` on SearXNG requests; clients and weaker config cannot downgrade it. | ✓ |
| Config default with validation | Default to `2` and reject weaker configured values. | |
| Agent discretion | Let planning decide the strictness. | |

**User's choice:** Hard-forced.
**Notes:** This locks Phase 2 to strict safe-search enforcement.

---

## Reranking Visibility

| Option | Description | Selected |
|--------|-------------|----------|
| Numeric scores only | Return only compact rank/score data for retained results. | |
| Short rationales | Include brief rationale strings for ranked results. | |
| Full selected/rejected metadata | Include enough candidate metadata to debug ordering and filtering decisions. | ✓ |

**User's choice:** Full metadata.
**Notes:** Phase 2 should make ranking decisions inspectable, including selected and rejected candidates where useful.

---

## OpenAI Failure Behavior

| Option | Description | Selected |
|--------|-------------|----------|
| Fail clearly | Treat missing/failed reranker model configuration or calls as runtime failure. | ✓ |
| Fallback deterministic ranking | Allow local development to continue without real model ranking. | |
| Configured mock mode only in tests | Restrict fallback behavior to automated tests. | |

**User's choice:** Fail.
**Notes:** Runtime should not silently pretend reranking happened. Test doubles remain acceptable for automated tests.

---

## Local Privacy Rotation Shape

| Option | Description | Selected |
|--------|-------------|----------|
| Request/session identifiers only | Rotate the smallest local state surface. | |
| User-agent/cookie/cache reset too | Rotate/reset broader local request state. | |
| Timing jitter as well within safety limits | Include request timing variation. | |
| Fixed interval rotation | Rotate local privacy state on a predictable fixed interval. | ✓ |

**User's choice:** Just rotate at fixed intervals of an hour.
**Notes:** Phase 2 should implement one-hour interval rotation for local privacy state and preserve the non-proxy safety boundary.

---

## the agent's Discretion

- Module boundaries, exact metadata field names, SearXNG client shape, OpenAI wrapper shape, and test fixture details.
- Concrete local state included in hourly privacy rotation, as long as the one-hour interval and safety boundary are preserved.

## Deferred Ideas

None.
