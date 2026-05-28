import type { RuntimeConfig } from "../config.js";
import type { CrawlCandidate, CrawlFailureReason, CrawledCandidate } from "./types.js";

type Crawl4aiMarkdown =
  | string
  | {
      raw_markdown?: unknown; // debug-only source field from crawl4ai
      markdown_with_citations?: unknown;
      references_markdown?: unknown;
      fit_markdown?: unknown;
      fit_html?: unknown;
    };

type Crawl4aiResponse = {
  success?: unknown;
  error?: unknown;
  markdown?: Crawl4aiMarkdown;
  cleaned_html?: unknown;
  cleanedHtml?: unknown; // debug-only source field from crawl4ai
  fit_html?: unknown;
  status_code?: unknown;
  http_status?: unknown;
  metadata?: {
    status_code?: unknown;
    status?: unknown;
  };
  results?: unknown;
  result?: unknown;
  data?: unknown;
};

export async function crawlWithCrawl4ai(
  config: RuntimeConfig,
  candidate: CrawlCandidate
): Promise<CrawledCandidate> {
  const startedAt = Date.now();
  const signal = AbortSignal.timeout(config.crawlTimeoutMs);
  let response: Response;

  try {
    response = await fetch(resolveCrawl4aiEndpoint(config.crawl4aiUrl), {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({ urls: [candidate.url] }),
      signal
    });
  } catch (error) {
    if (signal.aborted) {
      throw new Error("crawl4ai crawl timed out");
    }
    throw error;
  }

  if (!response.ok) {
    throw new Error(`crawl4ai crawl failed with HTTP ${response.status}`);
  }

  let body: Crawl4aiResponse;
  try {
    body = normalizeResponseBody((await response.json()) as Crawl4aiResponse);
  } catch {
    throw new Error("Invalid crawl4ai JSON response");
  }

  if (body.success === false || typeof body.error === "string") {
    throw new Error(`crawl4ai crawl failed: ${typeof body.error === "string" ? body.error : "unsuccessful response"}`);
  }

  const markdown = normalizeMarkdown(body.markdown);
  const cleanedHtml = firstString(body.cleaned_html, body.cleanedHtml, body.fit_html, markdown.fitHtml);
  if (!markdown.raw && !cleanedHtml) {
    throw new Error("Invalid crawl4ai response: no usable crawl content");
  }

  const httpStatus = firstNumber(body.status_code, body.http_status, body.metadata?.status_code, body.metadata?.status);

  return {
    candidateId: candidate.candidateId,
    url: candidate.url,
    title: candidate.title,
    status: "success",
    markdown: markdown.raw,
    markdownWithCitations: markdown.withCitations, // debug-only source text
    referencesMarkdown: markdown.references,
    cleanedHtml, // debug-only source text
    httpStatus,
    durationMs: Date.now() - startedAt,
    attempts: 1
  };
}

export function classifyCrawlFailure(error: unknown): CrawlFailureReason {
  const message = error instanceof Error ? error.message : String(error);
  const restrictedFilterPattern = /restricted|captcha|paywall|auth/i;
  if (/timed out|abort/i.test(message)) {
    return "timeout";
  }
  if (/HTTP \d+/i.test(message)) {
    return "http_error";
  }
  if (/JSON|response/i.test(message)) {
    return "invalid_response";
  }
  if (restrictedFilterPattern.test(message)) {
    return "restricted";
  }
  if (/network|fetch/i.test(message)) {
    return "network_error";
  }
  return "unknown";
}

function resolveCrawl4aiEndpoint(baseUrl: string): string {
  const url = new URL(baseUrl);
  const normalizedPath = url.pathname.replace(/\/+$/, "");
  if (normalizedPath === "" || normalizedPath === "/") {
    url.pathname = "/crawl";
  }
  return url.toString();
}

function normalizeResponseBody(body: Crawl4aiResponse): Crawl4aiResponse {
  if (Array.isArray(body)) {
    return (body[0] ?? {}) as Crawl4aiResponse;
  }
  if (Array.isArray(body.results)) {
    return (body.results[0] ?? {}) as Crawl4aiResponse;
  }
  if (isObject(body.result)) {
    return body.result as Crawl4aiResponse;
  }
  if (Array.isArray(body.data)) {
    return (body.data[0] ?? {}) as Crawl4aiResponse;
  }
  if (isObject(body.data)) {
    return body.data as Crawl4aiResponse;
  }
  return body;
}

function normalizeMarkdown(markdown: Crawl4aiMarkdown | undefined): {
  raw?: string;
  withCitations?: string;
  references?: string;
  fitHtml?: string;
} {
  if (typeof markdown === "string") {
    return { raw: markdown };
  }
  if (!markdown || typeof markdown !== "object") {
    return {};
  }

  return {
    raw: firstString(markdown.raw_markdown, markdown.fit_markdown), // debug-only source text
    withCitations: firstString(markdown.markdown_with_citations),
    references: firstString(markdown.references_markdown),
    fitHtml: firstString(markdown.fit_html)
  };
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string") {
      return value;
    }
  }
  return undefined;
}

function firstNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === "number") {
      return value;
    }
  }
  return undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
