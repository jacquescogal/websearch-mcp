import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("smoke client includes stale-runtime and typed-error diagnostics", () => {
  const smoke = readFileSync("scripts/smoke-mcp.ts", "utf8");

  assert.match(smoke, /stale Docker image/i);
  assert.match(smoke, /docker compose up --build/);
  assert.match(smoke, /WEBSEARCH_SMOKE_MANAGED_TYPED_ERROR/);
  assert.match(smoke, /Expected typed MCP error, but search succeeded because/i);
  assert.match(smoke, /semantic_search tool should be listed/);
  assert.match(smoke, /contract should document semantic_search/);
  assert.match(smoke, /QUERY_GENERATED/);
  assert.match(smoke, /semantic-query prompt should be listed/);
});
