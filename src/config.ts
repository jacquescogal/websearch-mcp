export type RuntimeConfig = {
  host: string;
  port: number;
  defaultResults: number;
  maxResults: number;
  allowedHosts: string[];
  allowedOrigins: string[];
};

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 3000;
const DEFAULT_RESULTS = 5;
const DEFAULT_MAX_RESULTS = 20;
const HARD_MAX_RESULTS = 20;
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

  return {
    host,
    port,
    defaultResults,
    maxResults,
    allowedHosts: parseCsvEnv(env.WEBSEARCH_ALLOWED_HOSTS, DEFAULT_ALLOWED_HOSTS),
    allowedOrigins: parseCsvEnv(env.WEBSEARCH_ALLOWED_ORIGINS, DEFAULT_ALLOWED_ORIGINS)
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
