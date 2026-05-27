import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const settings = readFileSync(new URL("../searxng/settings.yml", import.meta.url), "utf8");

test("local SearXNG config removes engines that are unsuitable for this dev stack", () => {
  for (const engine of ["ahmia", "torch", "radio browser"]) {
    assert.match(
      settings,
      new RegExp(`\\n      - ${engine}\\n`),
      `${engine} should be removed for local Docker startup`
    );
  }
});
