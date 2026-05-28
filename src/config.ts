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
  crawl4aiUrl: string;
  crawlTimeoutMs: number;
  crawlConcurrency: number;
  crawlMaxPages: number;
  openaiApiKey?: string;
  openaiQueryModel?: string;
  openaiRerankModel?: string;
  openaiNoiseModel?: string;
  openaiTimeoutMs: number;
  openaiMaxOutputTokens: number;
  cleanExcerptMaxChars: number;
  cleanDebugContentMaxChars: number;
  debugMetadataEnabled: boolean;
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
const DEFAULT_CRAWL4AI_URL = "http://crawl4ai:11235";
const DEFAULT_CRAWL_TIMEOUT_MS = 20000;
const DEFAULT_CRAWL_CONCURRENCY = 3;
const DEFAULT_CRAWL_MAX_PAGES = 5;
const DEFAULT_OPENAI_TIMEOUT_MS = 30000;
const DEFAULT_OPENAI_MAX_OUTPUT_TOKENS = 1200;
const DEFAULT_CLEAN_EXCERPT_MAX_CHARS = 2000;
const DEFAULT_CLEAN_DEBUG_CONTENT_MAX_CHARS = 12000;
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
  const crawl4aiUrl = parseUrlEnv(
    env.WEBSEARCH_CRAWL4AI_URL,
    "WEBSEARCH_CRAWL4AI_URL",
    DEFAULT_CRAWL4AI_URL
  );
  const crawlTimeoutMs = parseIntegerEnv(
    env.WEBSEARCH_CRAWL_TIMEOUT_MS,
    "WEBSEARCH_CRAWL_TIMEOUT_MS",
    DEFAULT_CRAWL_TIMEOUT_MS
  );
  const crawlConcurrency = parseIntegerEnv(
    env.WEBSEARCH_CRAWL_CONCURRENCY,
    "WEBSEARCH_CRAWL_CONCURRENCY",
    DEFAULT_CRAWL_CONCURRENCY
  );
  const crawlMaxPages = parseIntegerEnv(
    env.WEBSEARCH_CRAWL_MAX_PAGES,
    "WEBSEARCH_CRAWL_MAX_PAGES",
    DEFAULT_CRAWL_MAX_PAGES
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
  const cleanExcerptMaxChars = parseIntegerEnv(
    env.WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS,
    "WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS",
    DEFAULT_CLEAN_EXCERPT_MAX_CHARS
  );
  const cleanDebugContentMaxChars = parseIntegerEnv(
    env.WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS,
    "WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS",
    DEFAULT_CLEAN_DEBUG_CONTENT_MAX_CHARS
  );
  const debugMetadataEnabled = parseBooleanEnv(env.WEBSEARCH_DEBUG_METADATA, "WEBSEARCH_DEBUG_METADATA", false);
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
  if (crawlTimeoutMs < 1) {
    throw new Error("WEBSEARCH_CRAWL_TIMEOUT_MS must be at least 1");
  }
  if (crawlConcurrency < 1) {
    throw new Error("WEBSEARCH_CRAWL_CONCURRENCY must be at least 1");
  }
  if (crawlMaxPages < 1) {
    throw new Error("WEBSEARCH_CRAWL_MAX_PAGES must be at least 1");
  }
  if (crawlMaxPages > rerankCandidateLimit) {
    throw new Error("WEBSEARCH_CRAWL_MAX_PAGES cannot exceed WEBSEARCH_RERANK_CANDIDATES");
  }
  if (openaiTimeoutMs < 1) {
    throw new Error("WEBSEARCH_OPENAI_TIMEOUT_MS must be at least 1");
  }
  if (openaiMaxOutputTokens < 1) {
    throw new Error("WEBSEARCH_OPENAI_MAX_OUTPUT_TOKENS must be at least 1");
  }
  if (cleanExcerptMaxChars < 1) {
    throw new Error("WEBSEARCH_CLEAN_EXCERPT_MAX_CHARS must be at least 1");
  }
  if (cleanDebugContentMaxChars < 1) {
    throw new Error("WEBSEARCH_CLEAN_DEBUG_CONTENT_MAX_CHARS must be at least 1");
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
    crawl4aiUrl,
    crawlTimeoutMs,
    crawlConcurrency,
    crawlMaxPages,
    openaiApiKey: parseOptionalStringEnv(env.OPENAI_API_KEY),
    openaiQueryModel: parseOptionalStringEnv(env.WEBSEARCH_OPENAI_QUERY_MODEL),
    openaiRerankModel: parseOptionalStringEnv(env.WEBSEARCH_OPENAI_RERANK_MODEL),
    openaiNoiseModel: parseOptionalStringEnv(env.WEBSEARCH_OPENAI_NOISE_MODEL),
    openaiTimeoutMs,
    openaiMaxOutputTokens,
    cleanExcerptMaxChars,
    cleanDebugContentMaxChars,
    debugMetadataEnabled,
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

function parseBooleanEnv(value: string | undefined, name: string, defaultValue: boolean): boolean {
  if (value === undefined || value.trim() === "") {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }
  throw new Error(`${name} must be true or false`);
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
