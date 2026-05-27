import { createHash } from "node:crypto";

import type { RuntimeConfig } from "../config.js";
import type { LocalRateLimiter, PrivacyRotationState, PrivacyRotationStore } from "./types.js";

export const ROTATION_INTERVAL_MS = 60 * 60 * 1000;

type RateLimitConfig = Pick<RuntimeConfig, "searchRateLimitPerMinute" | "searchRateLimitBurst">;
type RotationConfig = Pick<RuntimeConfig, "privacyMaxDelayMs" | "privacyUserAgents">;

export class PrivacyRotationStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrivacyRotationStateError";
  }
}

export class LocalSearchRateLimitError extends Error {
  constructor(message = "Local search rate limit exceeded") {
    super(message);
    this.name = "LocalSearchRateLimitError";
  }
}

export function currentRotationBucket(now: Date | number = Date.now()): number {
  const timestamp = typeof now === "number" ? now : now.getTime();
  return Math.floor(timestamp / ROTATION_INTERVAL_MS);
}

export function createRotationState(bucket: number, config: RotationConfig): PrivacyRotationState {
  if (!Number.isInteger(bucket) || bucket < 0) {
    throw new PrivacyRotationStateError("Privacy rotation bucket must be a non-negative integer");
  }
  if (!Number.isInteger(config.privacyMaxDelayMs) || config.privacyMaxDelayMs < 0 || config.privacyMaxDelayMs > 1000) {
    throw new PrivacyRotationStateError("WEBSEARCH_PRIVACY_MAX_DELAY_MS must be an integer from 0 through 1000");
  }
  if (config.privacyUserAgents.length === 0) {
    throw new PrivacyRotationStateError("WEBSEARCH_PRIVACY_USER_AGENTS must include at least one value");
  }

  const generation = stableToken("generation", bucket);
  const userAgentProfile = config.privacyUserAgents[bucket % config.privacyUserAgents.length];
  if (!userAgentProfile) {
    throw new PrivacyRotationStateError("WEBSEARCH_PRIVACY_USER_AGENTS must include at least one value");
  }

  return {
    bucket,
    generationId: `local-generation-${generation}`,
    sessionId: `local-session-${stableToken("session", bucket)}`,
    cookieJarId: `local-cookie-jar-${stableToken("cookie-jar", bucket)}`,
    userAgentProfile,
    cacheNamespace: `local-cache-${stableToken("cache", bucket)}`,
    delayMs: boundedDelayMs(bucket, config.privacyMaxDelayMs)
  };
}

export function createPrivacyRotationStore(config: RotationConfig): PrivacyRotationStore {
  const states = new Map<number, PrivacyRotationState>();

  return {
    current(now: Date | number = Date.now()): PrivacyRotationState {
      const bucket = currentRotationBucket(now);
      const cached = states.get(bucket);
      if (cached) {
        return cached;
      }

      const state = createRotationState(bucket, config);
      states.set(bucket, state);
      return state;
    }
  };
}

export function createLocalSearchRateLimiter(config: RateLimitConfig): LocalRateLimiter {
  validateRateLimitConfig(config);

  let tokens = config.searchRateLimitBurst;
  let lastRefillMs = Date.now();
  const refillPerMs = config.searchRateLimitPerMinute / 60_000;

  return {
    consume(now: Date | number = Date.now()): void {
      const nowMs = typeof now === "number" ? now : now.getTime();
      const elapsedMs = Math.max(0, nowMs - lastRefillMs);
      tokens = Math.min(config.searchRateLimitBurst, tokens + elapsedMs * refillPerMs);
      lastRefillMs = nowMs;

      if (tokens < 1) {
        throw new LocalSearchRateLimitError();
      }

      tokens -= 1;
    }
  };
}

function validateRateLimitConfig(config: RateLimitConfig): void {
  if (!Number.isInteger(config.searchRateLimitPerMinute) || config.searchRateLimitPerMinute < 1) {
    throw new LocalSearchRateLimitError("WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE must be at least 1");
  }
  if (!Number.isInteger(config.searchRateLimitBurst) || config.searchRateLimitBurst < 1) {
    throw new LocalSearchRateLimitError("WEBSEARCH_SEARCH_RATE_LIMIT_BURST must be at least 1");
  }
  if (config.searchRateLimitBurst > config.searchRateLimitPerMinute) {
    throw new LocalSearchRateLimitError(
      "WEBSEARCH_SEARCH_RATE_LIMIT_BURST cannot exceed WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE"
    );
  }
}

function boundedDelayMs(bucket: number, maxDelayMs: number): number {
  if (maxDelayMs === 0) {
    return 0;
  }
  const hash = createHash("sha256").update(`delay:${bucket}`).digest();
  return hash.readUInt32BE(0) % (maxDelayMs + 1);
}

function stableToken(name: string, bucket: number): string {
  return createHash("sha256").update(`${name}:${bucket}`).digest("hex").slice(0, 24);
}
