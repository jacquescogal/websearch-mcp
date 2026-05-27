import type { RuntimeConfig } from "../config.js";
import type { PrivacyRotationState, SearchCandidate } from "./types.js";

type SearxngSearchOptions = {
  query: string;
  limit: number;
  privacy?: PrivacyRotationState;
};

type SearxngResult = {
  title?: unknown;
  url?: unknown;
  content?: unknown;
  engine?: unknown;
  engines?: unknown;
  category?: unknown;
  score?: unknown;
};

type SearxngResponse = {
  results?: unknown;
};

export async function searchSearxng(
  config: RuntimeConfig,
  options: SearxngSearchOptions
): Promise<SearchCandidate[]> {
  const url = new URL("/search", config.searxngUrl);
  url.searchParams.set("q", options.query);
  url.searchParams.set("format", "json");
  url.searchParams.set("safesearch", "2");
  url.searchParams.set("pageno", "1");

  const signal = AbortSignal.timeout(config.searchTimeoutMs);
  let response: Response;
  try {
    if (options.privacy?.delayMs) {
      await delay(options.privacy.delayMs);
    }

    response = await fetch(url, {
      headers: buildPrivacyHeaders(options.privacy),
      signal
    });
  } catch (error) {
    if (signal.aborted) {
      throw new Error("SearXNG search timed out");
    }
    throw error;
  }

  if (!response.ok) {
    throw new Error(`SearXNG search failed with HTTP ${response.status}`);
  }

  let body: SearxngResponse;
  try {
    body = (await response.json()) as SearxngResponse;
  } catch {
    throw new Error("Invalid SearXNG JSON response");
  }

  if (!Array.isArray(body.results)) {
    return [];
  }

  return body.results
    .slice(0, options.limit)
    .map((result, index) => normalizeResult(result as SearxngResult, index + 1))
    .filter((candidate): candidate is SearchCandidate => candidate !== undefined);
}

function normalizeResult(result: SearxngResult, position: number): SearchCandidate | undefined {
  if (typeof result.title !== "string" || typeof result.url !== "string") {
    return undefined;
  }

  const source: SearchCandidate["source"] = {
    upstream: "searxng"
  };
  if (typeof result.engine === "string") {
    source.engine = result.engine;
  }
  if (Array.isArray(result.engines) && result.engines.every((engine) => typeof engine === "string")) {
    source.engines = result.engines;
  }
  if (typeof result.category === "string") {
    source.category = result.category;
  }
  if (typeof result.score === "number") {
    source.score = result.score;
  }

  return {
    candidateId: `result-${position}`,
    title: result.title,
    url: result.url,
    snippet: typeof result.content === "string" ? result.content : "",
    source,
    position
  };
}

function buildPrivacyHeaders(privacy: PrivacyRotationState | undefined): HeadersInit | undefined {
  if (!privacy) {
    return undefined;
  }

  return {
    "User-Agent": privacy.userAgentProfile,
    "X-Websearch-Session": privacy.sessionId,
    "X-Websearch-Cache-Namespace": privacy.cacheNamespace,
    Cookie: [
      `websearch_session=${encodeURIComponent(privacy.sessionId)}`,
      `websearch_cookie_jar=${encodeURIComponent(privacy.cookieJarId)}`
    ].join("; ")
  };
}

async function delay(delayMs: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, delayMs);
  });
}
