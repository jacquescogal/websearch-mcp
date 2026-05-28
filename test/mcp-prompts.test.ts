import assert from "node:assert/strict";
import { test } from "node:test";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerWebsearchPrompts } from "../src/mcp/prompts.js";
import { cleanupDeveloperInstructions } from "../src/prompts/cleanup.js";
import { rerankDeveloperInstructions } from "../src/prompts/rerank.js";
import { semanticQueryDeveloperInstructions } from "../src/prompts/semantic-query.js";
import { urlCleanupDeveloperInstructions } from "../src/prompts/url-cleanup.js";

type RegisteredPrompt = {
  name: string;
  config: { title?: string; description?: string };
  callback: (extra: unknown) => Promise<{
    description?: string;
    messages: Array<{ role: "user" | "assistant"; content: { type: "text"; text: string } }>;
  }>;
};

test("registers active semantic query, rerank, cleanup, and URL cleanup prompt contracts", async () => {
  const prompts = registerPrompts();

  assert.deepEqual(
    prompts.map((prompt) => prompt.name).sort(),
    ["cleanup", "rerank", "semantic-query", "url-cleanup"]
  );
  assert.equal(prompts.some((prompt) => prompt.name === "search"), false);
  assert.equal(prompts.some((prompt) => prompt.name === "crawl"), false);

  for (const prompt of prompts) {
    const result = await prompt.callback({});
    assert.equal(result.messages.length, 1);
    assert.equal(result.messages[0]?.role, "user");
    assert.equal(result.messages[0]?.content.type, "text");
    assert.match(result.messages[0]?.content.text ?? "", /modelEnvVar/i);
    assert.match(result.messages[0]?.content.text ?? "", /does not bypass/i);
  }
});

test("semantic query, rerank, cleanup, and URL cleanup prompt messages include active source instructions", async () => {
  const semanticQuery = await getPromptText("semantic-query");
  const rerank = await getPromptText("rerank");
  const cleanup = await getPromptText("cleanup");
  const urlCleanup = await getPromptText("url-cleanup");

  assert.match(semanticQuery, /WEBSEARCH_OPENAI_QUERY_MODEL/);
  assert.match(semanticQuery, /selected SearXNG query/);
  assert.match(semanticQuery, /Not applicable/);
  assert.match(semanticQuery, new RegExp(escapeRegex(semanticQueryDeveloperInstructions.slice(0, 60))));

  assert.match(rerank, /WEBSEARCH_OPENAI_RERANK_MODEL/);
  assert.match(rerank, /duplicate/);
  assert.match(rerank, /search_artifact/);
  assert.match(rerank, new RegExp(escapeRegex(rerankDeveloperInstructions.slice(0, 60))));

  assert.match(cleanup, /WEBSEARCH_OPENAI_NOISE_MODEL/);
  assert.match(cleanup, /restricted/);
  assert.match(cleanup, /cleanup_failed/);
  assert.match(cleanup, new RegExp(escapeRegex(cleanupDeveloperInstructions.slice(0, 60))));

  assert.match(urlCleanup, /WEBSEARCH_OPENAI_NOISE_MODEL/);
  assert.match(urlCleanup, /mostly-full Markdown-like/);
  assert.match(urlCleanup, /cookie_banner/);
  assert.match(urlCleanup, new RegExp(escapeRegex(urlCleanupDeveloperInstructions.slice(0, 60))));

  assert.equal(rerank.includes("websearch://prompts/search"), false);
  assert.equal(semanticQuery.includes("websearch://prompts/crawl"), false);
  assert.equal(cleanup.includes("websearch://prompts/crawl"), false);
});

function registerPrompts(): RegisteredPrompt[] {
  const prompts: RegisteredPrompt[] = [];
  const server = {
    registerPrompt: (name: string, config: RegisteredPrompt["config"], callback: RegisteredPrompt["callback"]) => {
      prompts.push({ name, config, callback });
    }
  } as unknown as McpServer;

  registerWebsearchPrompts(server);
  return prompts;
}

async function getPromptText(name: string): Promise<string> {
  const prompt = registerPrompts().find((item) => item.name === name);
  assert.ok(prompt);
  const result = await prompt.callback({});
  return result.messages[0]?.content.text ?? "";
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
