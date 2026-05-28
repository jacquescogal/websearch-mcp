import { createHash, randomUUID } from "node:crypto";

import type {
  SearchPipelineCounts,
  SearchPipelineStatus,
  UrlCrawlCounts,
  UrlCrawlStatus
} from "../search/types.js";
import type { WebsearchErrorCode, WebsearchErrorStage } from "./errors.js";

export type SearchLogEvent = {
  event:
    | "search.start"
    | "search.stage"
    | "search.complete"
    | "search.failed"
    | "semantic_search.start"
    | "semantic_search.stage"
    | "semantic_search.complete"
    | "semantic_search.failed"
    | "crawl_url.start"
    | "crawl_url.stage"
    | "crawl_url.complete"
    | "crawl_url.failed";
  requestId: string;
  tool: "search" | "semantic_search" | "crawl_url";
  queryHash?: string;
  urlHash?: string;
  stage: string;
  status: "started" | "stage_complete" | SearchPipelineStatus | UrlCrawlStatus | "failed";
  durationMs: number;
  stageDurationMs?: number;
  requested: number;
  returned?: number;
  searched?: number;
  rerankedSelected?: number;
  crawlAttempted?: number;
  crawlSucceeded?: number;
  crawlFailed?: number;
  crawlRetried?: number;
  fallbackCrawled?: number;
  cleanupRetained?: number;
  cleanupFiltered?: number;
  cleanupFailed?: number;
  errorCode?: WebsearchErrorCode;
  retryable?: boolean;
  safeMessage?: string;
};

export type SearchLogSink = (event: SearchLogEvent) => void;

export type SearchLifecycleLogger = {
  requestId: string;
  start: () => void;
  stage: (event: { stage: string; counts?: Partial<SearchPipelineCounts> }) => void;
  complete: (event: { status: SearchPipelineStatus; counts: SearchPipelineCounts }) => void;
  failure: (event: {
    stage: WebsearchErrorStage | string;
    errorCode: WebsearchErrorCode;
    retryable: boolean;
    safeMessage: string;
  }) => void;
};

export type CrawlUrlLifecycleLogger = {
  requestId: string;
  start: () => void;
  stage: (event: { stage: string; counts?: Partial<UrlCrawlCounts> }) => void;
  complete: (event: { status: UrlCrawlStatus; counts: UrlCrawlCounts }) => void;
  failure: (event: {
    stage: WebsearchErrorStage | string;
    errorCode: WebsearchErrorCode;
    retryable: boolean;
    safeMessage: string;
  }) => void;
};

export function queryHash(query: string): string {
  return createHash("sha256").update(query).digest("hex").slice(0, 16);
}

export function urlHash(url: string): string {
  return queryHash(url);
}

export function createSearchRequestId(): string {
  return `search_${randomUUID()}`;
}

export function createCrawlUrlRequestId(): string {
  return `crawl_url_${randomUUID()}`;
}

export function defaultSearchLogSink(event: SearchLogEvent): void {
  console.log(JSON.stringify(event));
}

export function createCrawlUrlLifecycleLogger(input: {
  url: string;
  requestId?: string;
  now?: () => number;
  sink?: SearchLogSink;
}): CrawlUrlLifecycleLogger {
  const now = input.now ?? Date.now;
  const sink = input.sink ?? defaultSearchLogSink;
  const requestId = input.requestId ?? createCrawlUrlRequestId();
  const hash = urlHash(input.url);
  const startedAt = now();
  let lastStageAt = startedAt;

  const base = (
    event: SearchLogEvent["event"],
    stage: string,
    status: SearchLogEvent["status"]
  ): SearchLogEvent => ({
    event,
    requestId,
    tool: "crawl_url",
    urlHash: hash,
    stage,
    status,
    durationMs: now() - startedAt,
    requested: 1
  });

  return {
    requestId,
    start: () => {
      sink(base("crawl_url.start", "CRAWL_URL_START", "started"));
    },
    stage: (event) => {
      const current = now();
      const logEvent = withUrlCounts(base("crawl_url.stage", event.stage, "stage_complete"), event.counts);
      logEvent.stageDurationMs = current - lastStageAt;
      lastStageAt = current;
      sink(logEvent);
    },
    complete: (event) => {
      sink(withUrlCounts(base("crawl_url.complete", "CRAWL_URL_COMPLETE", event.status), event.counts));
    },
    failure: (event) => {
      sink({
        ...base("crawl_url.failed", event.stage, "failed"),
        errorCode: event.errorCode,
        retryable: event.retryable,
        safeMessage: event.safeMessage
      });
    }
  };
}

export function createSearchLifecycleLogger(input: {
  query: string;
  requested: number;
  requestId?: string;
  now?: () => number;
  sink?: SearchLogSink;
  tool?: "search" | "semantic_search";
}): SearchLifecycleLogger {
  const now = input.now ?? Date.now;
  const sink = input.sink ?? defaultSearchLogSink;
  const requestId = input.requestId ?? createSearchRequestId();
  const hash = queryHash(input.query);
  const tool = input.tool ?? "search";
  const startedAt = now();
  let lastStageAt = startedAt;

  const eventName = (suffix: "start" | "stage" | "complete" | "failed") =>
    `${tool}.${suffix}` as SearchLogEvent["event"];

  const base = (event: SearchLogEvent["event"], stage: string, status: SearchLogEvent["status"]): SearchLogEvent => ({
    event,
    requestId,
    tool,
    queryHash: hash,
    stage,
    status,
    durationMs: now() - startedAt,
    requested: input.requested
  });

  return {
    requestId,
    start: () => {
      sink(base(eventName("start"), "SEARCH_START", "started"));
    },
    stage: (event) => {
      const current = now();
      const logEvent = withCounts(base(eventName("stage"), event.stage, "stage_complete"), event.counts);
      logEvent.stageDurationMs = current - lastStageAt;
      lastStageAt = current;
      sink(logEvent);
    },
    complete: (event) => {
      sink(withCounts(base(eventName("complete"), "SEARCH_COMPLETE", event.status), event.counts));
    },
    failure: (event) => {
      sink({
        ...base(eventName("failed"), event.stage, "failed"),
        errorCode: event.errorCode,
        retryable: event.retryable,
        safeMessage: event.safeMessage
      });
    }
  };
}

function withCounts(event: SearchLogEvent, counts: Partial<SearchPipelineCounts> | undefined): SearchLogEvent {
  if (!counts) {
    return event;
  }

  return {
    ...event,
    returned: counts.returned,
    searched: counts.searched,
    rerankedSelected: counts.rerankedSelected,
    crawlAttempted: counts.crawlAttempted,
    crawlSucceeded: counts.crawlSucceeded,
    crawlFailed: counts.crawlFailed,
    crawlRetried: counts.crawlRetried,
    fallbackCrawled: counts.fallbackCrawled,
    cleanupRetained: counts.cleanupRetained,
    cleanupFiltered: counts.cleanupFiltered,
    cleanupFailed: counts.cleanupFailed
  };
}

function withUrlCounts(event: SearchLogEvent, counts: Partial<UrlCrawlCounts> | undefined): SearchLogEvent {
  if (!counts) {
    return event;
  }

  return {
    ...event,
    returned: counts.cleanupRetained,
    crawlAttempted: counts.crawlAttempted,
    crawlSucceeded: counts.crawlSucceeded,
    crawlFailed: counts.crawlFailed,
    crawlRetried: counts.crawlRetried,
    cleanupRetained: counts.cleanupRetained,
    cleanupFiltered: counts.cleanupFiltered,
    cleanupFailed: counts.cleanupFailed
  };
}
