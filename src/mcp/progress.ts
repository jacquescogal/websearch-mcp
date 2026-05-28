import type { ServerNotification } from "@modelcontextprotocol/sdk/types.js";

import type { SearchPipelineProgressEvent, UrlCrawlProgressEvent } from "../search/types.js";

export const ProgressStage = {
  SearchStart: "SEARCH_START",
  QueryGenerated: "QUERY_GENERATED",
  SearchResults: "SEARCH_RESULTS",
  RerankComplete: "RERANK_COMPLETE",
  CrawlComplete: "CRAWL_COMPLETE",
  CleanupComplete: "CLEANUP_COMPLETE",
  SearchComplete: "SEARCH_COMPLETE",
  SearchFailed: "SEARCH_FAILED",
  CrawlUrlStart: "CRAWL_URL_START",
  CrawlUrlFetched: "CRAWL_URL_FETCHED",
  CrawlUrlCleaned: "CRAWL_URL_CLEANED",
  CrawlUrlComplete: "CRAWL_URL_COMPLETE",
  CrawlUrlFailed: "CRAWL_URL_FAILED"
} as const;

export type ProgressStage = (typeof ProgressStage)[keyof typeof ProgressStage];

export const SEARCH_PROGRESS_TOTAL = 6;
export const SEMANTIC_SEARCH_PROGRESS_TOTAL = 7;
export const CRAWL_URL_PROGRESS_TOTAL = 4;

const progressByStage: Record<
  Exclude<ProgressStage, typeof ProgressStage.SearchFailed | typeof ProgressStage.CrawlUrlFailed>,
  number
> = {
  [ProgressStage.SearchStart]: 1,
  [ProgressStage.QueryGenerated]: 2,
  [ProgressStage.SearchResults]: 2,
  [ProgressStage.RerankComplete]: 3,
  [ProgressStage.CrawlComplete]: 4,
  [ProgressStage.CleanupComplete]: 5,
  [ProgressStage.SearchComplete]: 6,
  [ProgressStage.CrawlUrlStart]: 1,
  [ProgressStage.CrawlUrlFetched]: 2,
  [ProgressStage.CrawlUrlCleaned]: 3,
  [ProgressStage.CrawlUrlComplete]: 4
};

type ProgressContext = {
  _meta?: {
    progressToken?: string | number;
  };
  sendNotification: (notification: ServerNotification) => Promise<void>;
};

export type SearchFailureProgress = {
  stage: typeof ProgressStage.SearchFailed;
  failedStage: string;
  errorCode: string;
  retryable: boolean;
  safeMessage: string;
};

type SearchProgressReporter = {
  notifyStart: () => Promise<void>;
  notifyQueryGenerated: (meta?: Record<string, unknown>) => Promise<void>;
  onProgress: (event: SearchPipelineProgressEvent) => Promise<void>;
  notifyComplete: (event: Pick<SearchPipelineProgressEvent, "status" | "counts">) => Promise<void>;
  notifyFailed: (event: Omit<SearchFailureProgress, "stage">) => Promise<void>;
};

type UrlCrawlProgressReporter = {
  notifyStart: () => Promise<void>;
  onProgress: (event: UrlCrawlProgressEvent) => Promise<void>;
  notifyComplete: (event: Pick<UrlCrawlProgressEvent, "status" | "counts">) => Promise<void>;
  notifyFailed: (event: Omit<SearchFailureProgress, "stage">) => Promise<void>;
};

export function createSearchProgressReporter(extra: ProgressContext, options?: { total?: number }): SearchProgressReporter;
export function createSearchProgressReporter(
  extra: ProgressContext,
  options: { total?: number } = {}
): SearchProgressReporter {
  const total = options.total ?? SEARCH_PROGRESS_TOTAL;
  let completeSent = false;
  return {
    notifyStart: () =>
      notifyProgress(extra, ProgressStage.SearchStart, progressByStage[ProgressStage.SearchStart], total, {
        stage: ProgressStage.SearchStart
      }),
    notifyQueryGenerated: (meta = {}) =>
      notifyProgress(extra, ProgressStage.QueryGenerated, 2, total, {
        stage: ProgressStage.QueryGenerated,
        ...meta
      }),
    onProgress: async (event) => {
      if (event.stage === ProgressStage.SearchComplete) {
        completeSent = true;
      }
      await notifySearchProgress(extra, event, total);
    },
    notifyComplete: async (event) => {
      if (completeSent) {
        return;
      }
      completeSent = true;
      await notifySearchProgress(extra, {
        stage: ProgressStage.SearchComplete,
        status: event.status,
        counts: event.counts
      }, total);
    },
    notifyFailed: (event) =>
      notifyProgress(extra, ProgressStage.SearchFailed, total, total, {
        stage: ProgressStage.SearchFailed,
        ...event
      })
  };
}

export async function notifySearchStart(extra: ProgressContext): Promise<void> {
  await notifyProgress(extra, ProgressStage.SearchStart, progressByStage[ProgressStage.SearchStart], SEARCH_PROGRESS_TOTAL, {
    stage: ProgressStage.SearchStart
  });
}

export function createUrlCrawlProgressReporter(extra: ProgressContext): UrlCrawlProgressReporter {
  let completeSent = false;
  return {
    notifyStart: () =>
      notifyProgress(
        extra,
        ProgressStage.CrawlUrlStart,
        progressByStage[ProgressStage.CrawlUrlStart],
        CRAWL_URL_PROGRESS_TOTAL,
        { stage: ProgressStage.CrawlUrlStart }
      ),
    onProgress: async (event) => {
      if (event.stage === "CRAWL_COMPLETE") {
        await notifyProgress(
          extra,
          ProgressStage.CrawlUrlFetched,
          progressByStage[ProgressStage.CrawlUrlFetched],
          CRAWL_URL_PROGRESS_TOTAL,
          { stage: ProgressStage.CrawlUrlFetched, counts: event.counts }
        );
        return;
      }
      if (event.stage === "CLEANUP_COMPLETE") {
        await notifyProgress(
          extra,
          ProgressStage.CrawlUrlCleaned,
          progressByStage[ProgressStage.CrawlUrlCleaned],
          CRAWL_URL_PROGRESS_TOTAL,
          { stage: ProgressStage.CrawlUrlCleaned, counts: event.counts }
        );
        return;
      }
      if (event.stage === "URL_CRAWL_COMPLETE") {
        completeSent = true;
        await notifyProgress(
          extra,
          ProgressStage.CrawlUrlComplete,
          progressByStage[ProgressStage.CrawlUrlComplete],
          CRAWL_URL_PROGRESS_TOTAL,
          { stage: ProgressStage.CrawlUrlComplete, status: event.status, counts: event.counts }
        );
      }
    },
    notifyComplete: async (event) => {
      if (completeSent) {
        return;
      }
      completeSent = true;
      await notifyProgress(
        extra,
        ProgressStage.CrawlUrlComplete,
        progressByStage[ProgressStage.CrawlUrlComplete],
        CRAWL_URL_PROGRESS_TOTAL,
        { stage: ProgressStage.CrawlUrlComplete, status: event.status, counts: event.counts }
      );
    },
    notifyFailed: (event) =>
      notifyProgress(extra, ProgressStage.CrawlUrlFailed, CRAWL_URL_PROGRESS_TOTAL, CRAWL_URL_PROGRESS_TOTAL, {
        stage: ProgressStage.CrawlUrlFailed,
        ...event
      })
  };
}

async function notifySearchProgress(
  extra: ProgressContext,
  event: SearchPipelineProgressEvent,
  total: number
): Promise<void> {
  const meta: Record<string, unknown> = {
    stage: event.stage
  };
  if (event.status) {
    meta.status = event.status;
  }
  if (event.counts) {
    meta.counts = event.counts;
  }
  const offset = total === SEMANTIC_SEARCH_PROGRESS_TOTAL ? 1 : 0;
  await notifyProgress(extra, event.stage, progressByStage[event.stage] + offset, total, meta);
}

async function notifyProgress(
  extra: ProgressContext,
  stage: ProgressStage,
  progress: number,
  total: number,
  meta: Record<string, unknown>
): Promise<void> {
  const progressToken = extra._meta?.progressToken;
  if (progressToken === undefined) {
    return;
  }

  await extra.sendNotification({
    method: "notifications/progress",
    params: {
      progressToken,
      progress,
      total,
      message: stage,
      _meta: meta
    }
  } as ServerNotification);
}
