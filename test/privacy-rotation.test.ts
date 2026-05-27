import assert from "node:assert/strict";
import { test } from "node:test";

import type { RuntimeConfig } from "../src/config.js";
import {
  createLocalSearchRateLimiter,
  createRotationState,
  currentRotationBucket,
  PrivacyRotationStateError,
  ROTATION_INTERVAL_MS
} from "../src/search/privacy-rotation.js";
import type { PrivacyRotationState } from "../src/search/types.js";

test("privacy rotation bucket uses exactly one hour in milliseconds", () => {
  assert.equal(ROTATION_INTERVAL_MS, 60 * 60 * 1000);
  assert.equal(currentRotationBucket(new Date("2026-05-27T10:00:00.000Z")), 494410);
  assert.equal(currentRotationBucket(new Date("2026-05-27T10:59:59.999Z")), 494410);
  assert.equal(currentRotationBucket(new Date("2026-05-27T11:00:00.000Z")), 494411);
});

test("privacy rotation state is stable within an hour and changes across hour buckets", () => {
  const firstBucket = currentRotationBucket(new Date("2026-05-27T10:15:00.000Z"));
  const sameBucket = currentRotationBucket(new Date("2026-05-27T10:59:59.999Z"));
  const nextBucket = currentRotationBucket(new Date("2026-05-27T11:00:00.000Z"));

  const first = createRotationState(firstBucket, config());
  const same = createRotationState(sameBucket, config());
  const next = createRotationState(nextBucket, config());

  assert.deepEqual(same, first);
  assert.notDeepEqual(next, first);
  assert.equal(first.bucket, firstBucket);
  assert.equal(next.bucket, nextBucket);
});

test("privacy rotation state contains only local bounded state categories", () => {
  const state = createRotationState(currentRotationBucket(Date.UTC(2026, 4, 27, 10, 0, 0)), config());

  assertNonEmptyLocalState(state);
  assert.equal(state.userAgentProfile, "WebsearchMCP/1.0 LocalResearch");
  assert.ok(state.delayMs >= 0);
  assert.ok(state.delayMs <= 250);

  const serialized = JSON.stringify(state);
  assert.doesNotMatch(serialized, /proxy|vpn|tor|captcha|paywall|evasion|bypass/i);
  assert.deepEqual(Object.keys(state).sort(), [
    "bucket",
    "cacheNamespace",
    "cookieJarId",
    "delayMs",
    "generationId",
    "sessionId",
    "userAgentProfile"
  ]);
});

test("configured local rate limiter allows budget, rejects over-limit, and refills after window", () => {
  const limiter = createLocalSearchRateLimiter({
    searchRateLimitPerMinute: 2,
    searchRateLimitBurst: 2
  });
  const start = new Date("2026-05-27T10:00:00.000Z");

  assert.doesNotThrow(() => limiter.consume(start));
  assert.doesNotThrow(() => limiter.consume(start));
  assert.throws(() => limiter.consume(start), /local search rate limit/i);
  assert.doesNotThrow(() => limiter.consume(new Date("2026-05-27T10:01:00.000Z")));
});

test("invalid privacy rotation config fails clearly before local state is returned", () => {
  assert.throws(
    () =>
      createRotationState(currentRotationBucket(Date.UTC(2026, 4, 27, 10, 0, 0)), {
        ...config(),
        privacyUserAgents: []
      }),
    PrivacyRotationStateError
  );
});

function assertNonEmptyLocalState(state: PrivacyRotationState): void {
  assert.match(state.generationId, /^local-generation-/);
  assert.match(state.sessionId, /^local-session-/);
  assert.match(state.cookieJarId, /^local-cookie-jar-/);
  assert.match(state.cacheNamespace, /^local-cache-/);
  assert.ok(state.userAgentProfile.length > 0);
}

function config(): RuntimeConfig {
  return {
    host: "127.0.0.1",
    port: 0,
    defaultResults: 5,
    maxResults: 20,
    allowedHosts: ["127.0.0.1"],
    allowedOrigins: ["http://127.0.0.1"],
    searxngUrl: "http://searxng:8080",
    searchTimeoutMs: 10000,
    rerankCandidateLimit: 20,
    crawl4aiUrl: "http://crawl4ai:11235",
    crawlTimeoutMs: 20000,
    crawlConcurrency: 3,
    crawlMaxPages: 5,
    openaiTimeoutMs: 30000,
    openaiMaxOutputTokens: 1200,
    openaiNoiseModel: "gpt-5.4-mini-test",
    cleanExcerptMaxChars: 2000,
    cleanDebugContentMaxChars: 12000,
    debugMetadataEnabled: false,
    privacyMaxDelayMs: 250,
    privacyUserAgents: ["WebsearchMCP/1.0 LocalResearch", "WebsearchMCP/1.0 LocalDocs"],
    searchRateLimitPerMinute: 60,
    searchRateLimitBurst: 10
  };
}
