import { createHash, randomUUID } from "node:crypto";

import type { SearchPipelineCounts, SearchPipelineProgressEvent, SearchPipelineStatus } from "../search/types.js";
import type { WebsearchErrorCode, WebsearchErrorStage } from "./errors.js";

export type SearchLogEvent = {
  event: "search.start" | "search.stage" | "search.complete" | "search.failed";
  requestId: string;
  queryHash: string;
  stage: string;
  status: "started" | "stage_complete" | SearchPipelineStatus | "failed";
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
  stage: (event: SearchPipelineProgressEvent) => void;
  complete: (event: { status: SearchPipelineStatus; counts: SearchPipelineCounts }) => void;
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

export function createSearchRequestId(): string {
  return `search_${randomUUID()}`;
}

export function defaultSearchLogSink(event: SearchLogEvent): void {
  console.log(JSON.stringify(event));
}

export function createSearchLifecycleLogger(input: {
  query: string;
  requested: number;
  requestId?: string;
  now?: () => number;
  sink?: SearchLogSink;
}): SearchLifecycleLogger {
  const now = input.now ?? Date.now;
  const sink = input.sink ?? defaultSearchLogSink;
  const requestId = input.requestId ?? createSearchRequestId();
  const hash = queryHash(input.query);
  const startedAt = now();
  let lastStageAt = startedAt;

  const base = (event: SearchLogEvent["event"], stage: string, status: SearchLogEvent["status"]): SearchLogEvent => ({
    event,
    requestId,
    queryHash: hash,
    stage,
    status,
    durationMs: now() - startedAt,
    requested: input.requested
  });

  return {
    requestId,
    start: () => {
      sink(base("search.start", "SEARCH_START", "started"));
    },
    stage: (event) => {
      const current = now();
      const logEvent = withCounts(base("search.stage", event.stage, "stage_complete"), event.counts);
      logEvent.stageDurationMs = current - lastStageAt;
      lastStageAt = current;
      sink(logEvent);
    },
    complete: (event) => {
      sink(withCounts(base("search.complete", "SEARCH_COMPLETE", event.status), event.counts));
    },
    failure: (event) => {
      sink({
        ...base("search.failed", event.stage, "failed"),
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
