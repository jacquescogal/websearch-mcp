import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const compose = readFileSync(new URL("../docker-compose.yml", import.meta.url), "utf8");
const envExample = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

test("Compose passes active Phase 2 runtime environment into the MCP server", () => {
  for (const variable of [
    "OPENAI_API_KEY", // env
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

test("Compose wires active crawl4ai service and crawl environment", () => {
  assert.match(compose, /^\s+crawl4ai:/m);
  assert.match(compose, /unclecode\/crawl4ai:/);
  assert.match(compose, /expose:\s*\n\s+- "11235"/);
  const crawl4aiSection = compose.slice(compose.indexOf("  crawl4ai:"));
  assert.doesNotMatch(crawl4aiSection, /^\s+ports:/m);

  for (const variable of [
    "WEBSEARCH_CRAWL4AI_URL",
    "WEBSEARCH_CRAWL_TIMEOUT_MS",
    "WEBSEARCH_CRAWL_CONCURRENCY",
    "WEBSEARCH_CRAWL_MAX_PAGES"
  ]) {
    assert.match(compose, new RegExp(`\\b${variable}:`), `${variable} should be passed through to mcp-server`);
  }

  assert.match(compose, /WEBSEARCH_CRAWL4AI_URL: "\$\{WEBSEARCH_CRAWL4AI_URL:-http:\/\/crawl4ai:11235\}"/);
});

test("Compose passes active Phase 3 cleanup environment into the MCP server", () => {
  for (const variable of [
    "WEBSEARCH_OPENAI_NOISE_MODEL",
    "WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS",
    "WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS",
    "WEBSEARCH_DEBUG_METADATA"
  ]) {
    assert.match(compose, new RegExp(`\\b${variable}:`), `${variable} should be passed through to mcp-server`);
  }
});

test("Phase 3 docs expose clean search status and cleanup settings", () => {
  for (const variable of [
    "WEBSEARCH_OPENAI_NOISE_MODEL",
    "WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS",
    "WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS",
    "WEBSEARCH_DEBUG_METADATA"
  ]) {
    assert.match(envExample, new RegExp(`^${variable}=`, "m"), `${variable} should be documented in .env.example`);
    assert.match(readme, new RegExp(`\\b${variable}\\b`), `${variable} should be documented in README.md`);
  }

  assert.match(readme, /status.*complete.*partial.*empty/i);
  assert.match(readme, /crawl4ai/i);
  assert.match(readme, /not a proxy and does not bypass/i);
});
