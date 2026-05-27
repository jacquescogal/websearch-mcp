# Phase 03: User Setup Required

**Generated:** 2026-05-27
**Phase:** 03-crawl-noise-reduction-and-result-assembly
**Status:** Incomplete

Complete these items for OpenAI cleanup/noise reduction to function with the real runtime. The code, config parsing, tests, and pipeline wiring are complete; only secret/model values require human-controlled account access.

## Environment Variables

| Status | Variable | Source | Add to |
|--------|----------|--------|--------|
| [ ] | `OPENAI_API_KEY` | OpenAI dashboard API key | `.env` or shell environment |
| [ ] | `WEBSEARCH_OPENAI_NOISE_MODEL` | Configured GPT-5.4 mini-class cleanup/noise model ID | `.env` or shell environment |

## Account Setup

- [ ] **Confirm OpenAI API access**
  - URL: https://platform.openai.com/
  - Skip if: An API key and allowed cleanup model are already configured locally.

## Verification

After completing setup, verify with:

```bash
npm test
npm run typecheck
```

Expected results:
- Tests pass without calling a real OpenAI cleanup model.
- Real `search` requests can call cleanup when `OPENAI_API_KEY` and `WEBSEARCH_OPENAI_NOISE_MODEL` are set.

---

**Once all items complete:** Mark status as "Complete" at top of file.
