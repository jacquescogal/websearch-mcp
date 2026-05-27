export type RuntimeConfig = {
  host: string;
  port: number;
  defaultResults: number;
  maxResults: number;
  allowedHosts: string[];
  allowedOrigins: string[];
  searxngUrl: string;
  searchTimeoutMs: number;
  rerankCandidateLimit: number;
  openaiApiKey?: string;
  openaiRerankModel?: string;
  openaiTimeoutMs: number;
  openaiMaxOutputTokens: number;
  privacyMaxDelayMs: number;
  privacyUserAgents: string[];
  searchRateLimitPerMinute: number;
  searchRateLimitBurst: number;
};

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 3000;
const DEFAULT_RESULTS = 5;
const DEFAULT_MAX_RESULTS = 20;
const HARD_MAX_RESULTS = 20;
const DEFAULT_SEARXNG_URL = "http://searxng:8080";
const DEFAULT_SEARCH_TIMEOUT_MS = 10000;
const DEFAULT_RERANK_CANDIDATES = 20;
const DEFAULT_OPENAI_TIMEOUT_MS = 30000;
const DEFAULT_OPENAI_MAX_OUTPUT_TOKENS = 1200;
const DEFAULT_PRIVACY_MAX_DELAY_MS = 250;
const MAX_PRIVACY_DELAY_MS = 1000;
const DEFAULT_PRIVACY_USER_AGENTS = ["WebsearchMCP/1.0 LocalResearch", "WebsearchMCP/1.0 LocalDocs"];
const DEFAULT_SEARCH_RATE_LIMIT_PER_MINUTE = 60;
const DEFAULT_SEARCH_RATE_LIMIT_BURST = 10;
const DEFAULT_ALLOWED_HOSTS = ["127.0.0.1", "localhost", "mcp-server", "websearch-mcp"];
const DEFAULT_ALLOWED_ORIGINS = ["http://127.0.0.1", "http://localhost"];

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const host = env.WEBSEARCH_MCP_HOST?.trim() || DEFAULT_HOST;
  const port = parseIntegerEnv(env.WEBSEARCH_MCP_PORT, "WEBSEARCH_MCP_PORT", DEFAULT_PORT);
  const defaultResults = parseIntegerEnv(
    env.WEBSEARCH_DEFAULT_RESULTS,
    "WEBSEARCH_DEFAULT_RESULTS",
    DEFAULT_RESULTS
  );
  const maxResults = parseIntegerEnv(
    env.WEBSEARCH_MAX_RESULTS,
    "WEBSEARCH_MAX_RESULTS",
    DEFAULT_MAX_RESULTS
  );
  const searxngUrl = parseUrlEnv(
    env.WEBSEARCH_SEARXNG_URL,
    "WEBSEARCH_SEARXNG_URL",
    DEFAULT_SEARXNG_URL
  );
  const searchTimeoutMs = parseIntegerEnv(
    env.WEBSEARCH_SEARCH_TIMEOUT_MS,
    "WEBSEARCH_SEARCH_TIMEOUT_MS",
    DEFAULT_SEARCH_TIMEOUT_MS
  );
  const rerankCandidateLimit = parseIntegerEnv(
    env.WEBSEARCH_RERANK_CANDIDATES,
    "WEBSEARCH_RERANK_CANDIDATES",
    DEFAULT_RERANK_CANDIDATES
  );
  const openaiTimeoutMs = parseIntegerEnv(
    env.WEBSEARCH_OPENAI_TIMEOUT_MS,
    "WEBSEARCH_OPENAI_TIMEOUT_MS",
    DEFAULT_OPENAI_TIMEOUT_MS
  );
  const openaiMaxOutputTokens = parseIntegerEnv(
    env.WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS,
    "WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS",
    DEFAULT_OPENAI_MAX_OUTPUT_TOKENS
  );
  const privacyMaxDelayMs = parseIntegerEnv(
    env.WEBSEARCH_PRIVACY_MAX_DELAY_MS,
    "WEBSEARCH_PRIVACY_MAX_DELAY_MS",
    DEFAULT_PRIVACY_MAX_DELAY_MS
  );
  const privacyUserAgents = parseRequiredCsvEnv(
    env.WEBSEARCH_PRIVACY_USER_AGENTS,
    "WEBSEARCH_PRIVACY_USER_AGENTS",
    DEFAULT_PRIVACY_USER_AGENTS
  );
  const searchRateLimitPerMinute = parseIntegerEnv(
    env.WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE,
    "WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE",
    DEFAULT_SEARCH_RATE_LIMIT_PER_MINUTE
  );
  const searchRateLimitBurst = parseIntegerEnv(
    env.WEBSEARCH_SEARCH_RATE_LIMIT_BURST,
    "WEBSEARCH_SEARCH_RATE_LIMIT_BURST",
    DEFAULT_SEARCH_RATE_LIMIT_BURST
  );

  if (port < 1 || port > 65535) {
    throw new Error("WEBSEARCH_MCP_PORT must be an integer from 1 through 65535");
  }
  if (defaultResults < 1) {
    throw new Error("WEBSEARCH_DEFAULT_RESULTS must be at least 1");
  }
  if (maxResults < 1) {
    throw new Error("WEBSEARCH_MAX_RESULTS must be at least 1");
  }
  if (maxResults > HARD_MAX_RESULTS) {
    throw new Error(`WEBSEARCH_MAX_RESULTS cannot exceed ${HARD_MAX_RESULTS}`);
  }
  if (defaultResults > maxResults) {
    throw new Error("WEBSEARCH_DEFAULT_RESULTS cannot exceed WEBSEARCH_MAX_RESULTS");
  }
  if (searchTimeoutMs < 1) {
    throw new Error("WEBSEARCH_SEARCH_TIMEOUT_MS must be at least 1");
  }
  if (rerankCandidateLimit < 1) {
    throw new Error("WEBSEARCH_RERANK_CANDIDATES must be at least 1");
  }
  if (rerankCandidateLimit < maxResults) {
    throw new Error("WEBSEARCH_RERANK_CANDIDATES must be at least WEBSEARCH_MAX_RESULTS");
  }
  if (openaiTimeoutMs < 1) {
    throw new Error("WEBSEARCH_OPENAI_TIMEOUT_MS must be at least 1");
  }
  if (openaiMaxOutputTokens < 1) {
    throw new Error("WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS must be at least 1");
  }
  if (privacyMaxDelayMs < 0 || privacyMaxDelayMs > MAX_PRIVACY_DELAY_MS) {
    throw new Error(`WEBSEARCH_PRIVACY_MAX_DELAY_MS must be an integer from 0 through ${MAX_PRIVACY_DELAY_MS}`);
  }
  if (searchRateLimitPerMinute < 1) {
    throw new Error("WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE must be at least 1");
  }
  if (searchRateLimitBurst < 1) {
    throw new Error("WEBSEARCH_SEARCH_RATE_LIMIT_BURST must be at least 1");
  }
  if (searchRateLimitBurst > searchRateLimitPerMinute) {
    throw new Error("WEBSEARCH_SEARCH_RATE_LIMIT_BURST cannot exceed WEBSEARCH_SEARCH_RATE_LIMIT_PER_MINUTE");
  }

  return {
    host,
    port,
    defaultResults,
    maxResults,
    allowedHosts: parseCsvEnv(env.WEBSEARCH_ALLOWED_HOSTS, DEFAULT_ALLOWED_HOSTS),
    allowedOrigins: parseCsvEnv(env.WEBSEARCH_ALLOWED_ORIGINS, DEFAULT_ALLOWED_ORIGINS),
    searxngUrl,
    searchTimeoutMs,
    rerankCandidateLimit,
    openaiApiKey: parseOptionalStringEnv(env.OPENAI_API_KEY),
    openaiRerankModel: parseOptionalStringEnv(env.WEBSEARCH_OPENAI_RERANK_MODEL),
    openaiTimeoutMs,
    openaiMaxOutputTokens,
    privacyMaxDelayMs,
    privacyUserAgents,
    searchRateLimitPerMinute,
    searchRateLimitBurst
  };
}

function parseIntegerEnv(value: string | undefined, name: string, defaultValue: number): number {
  if (value === undefined || value.trim() === "") {
    return defaultValue;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new Error(`${name} must be an integer`);
  }

  return parsed;
}

function parseCsvEnv(value: string | undefined, defaultValue: string[]): string[] {
  if (value === undefined || value.trim() === "") {
    return defaultValue;
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function parseRequiredCsvEnv(value: string | undefined, name: string, defaultValue: string[]): string[] {
  if (value === undefined) {
    return defaultValue;
  }
  if (value.trim() === "") {
    throw new Error(`${name} must include at least one value`);
  }

  const parsed = value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (parsed.length === 0) {
    throw new Error(`${name} must include at least one value`);
  }

  return parsed;
}

function parseOptionalStringEnv(value: string | undefined): string | undefined {
  const parsed = value?.trim();
  return parsed && parsed.length > 0 ? parsed : undefined;
}

function parseUrlEnv(value: string | undefined, name: string, defaultValue: string): string {
  const raw = value?.trim() || defaultValue;

  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error(`${name} must use http or https`);
    }
    return url.toString();
  } catch (error) {
    if (error instanceof Error && error.message === `${name} must use http or https`) {
      throw error;
    }
    throw new Error(`${name} must be a valid http or https URL`);
  }
}
