import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildSearchResponse,
  createSearchInputSchema
} from "../src/mcp/tools/search.js";

const schema = createSearchInputSchema({
  defaultResults: 5,
  maxResults: 20
});

test("rejects a blank query", () => {
  assert.throws(() => schema.parse({ query: "   " }), /query/i);
});

test("trims query and accepts explicit n", () => {
  const parsed = schema.parse({ query: "  mcp runtime  ", n: 2 });

  assert.deepEqual(parsed, { query: "mcp runtime", n: 2 });
});

test("defaults n to five when omitted", () => {
  const parsed = schema.parse({ query: "mcp runtime" });

  assert.equal(parsed.n, 5);
});

test("rejects n above the configured maximum", () => {
  assert.throws(() => schema.parse({ query: "mcp runtime", n: 21 }), /20/);
});

test("builds deterministic structured search output", () => {
  const response = buildSearchResponse({ query: "mcp runtime", n: 2 });

  assert.equal(response.query, "mcp runtime");
  assert.equal(response.count, 2);
  assert.equal(response.results.length, 2);
  assert.deepEqual(
    response.results.map((result) => result.rank),
    [1, 2]
  );
  assert.equal(response.results[0]?.title, "Deterministic result 1 for mcp runtime");
  assert.equal(response.results[0]?.url, "https://example.local/search/mcp-runtime/1");
  assert.equal(response.meta.upstream, "none");
});
