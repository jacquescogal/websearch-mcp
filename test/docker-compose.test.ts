import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const compose = readFileSync(new URL("../docker-compose.yml", import.meta.url), "utf8");

test("Compose passes active Phase 2 runtime environment into the MCP server", () => {
  for (const variable of [
    "OPENAI_API_KEY",
    "WEBSEARCH_OPENAI_RERANK_MODEL",
    "WEBSEARCH_OPENAI_TIMEOUT_MS",
    "WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS",
    "WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE",
    "WEBSEARCH_SEARCH_RATE_LIMIT_BURST",
    "WEBSEARCH_PRIVACY_MAX_DELAY_MS",
    "WEBSEARCH_PRIVACY_USER_AGENTS"
  ]) {
    assert.match(compose, new RegExp(`\\b${variable}:`), `${variable} should be passed through to mcp-server`);
  }
});
