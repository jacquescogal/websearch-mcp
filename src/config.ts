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
};

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 3000;
const DEFAULT_RESULTS = 5;
const DEFAULT_MAX_RESULTS = 20;
const HARD_MAX_RESULTS = 20;
const DEFAULT_SEARXNG_URL = "http://searxng:8080";
const DEFAULT_SEARCH_TIMEOUT_MS = 10000;
const DEFAULT_RERANK_CANDIDATES = 20;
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

  return {
    host,
    port,
    defaultResults,
    maxResults,
    allowedHosts: parseCsvEnv(env.WEBSEARCH_ALLOWED_HOSTS, DEFAULT_ALLOWED_HOSTS),
    allowedOrigins: parseCsvEnv(env.WEBSEARCH_ALLOWED_ORIGINS, DEFAULT_ALLOWED_ORIGINS),
    searxngUrl,
    searchTimeoutMs,
    rerankCandidateLimit
  };
}

function parseIntegerEnv(value: string | undefined, name: string, fallback: number): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new Error(`${name} must be an integer`);
  }

  return parsed;
}

function parseCsvEnv(value: string | undefined, fallback: string[]): string[] {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function parseUrlEnv(value: string | undefined, name: string, fallback: string): string {
  const raw = value?.trim() || fallback;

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
