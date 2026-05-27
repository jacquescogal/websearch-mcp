import type { ServerNotification } from "@modelcontextprotocol/sdk/types.js";

import type { SearchPipelineProgressEvent } from "../search/types.js";

export const ProgressStage = {
  SearchStart: "SEARCH_START",
  SearchResults: "SEARCH_RESULTS",
  RerankComplete: "RERANK_COMPLETE",
  CrawlComplete: "CRAWL_COMPLETE",
  CleanupComplete: "CLEANUP_COMPLETE",
  SearchComplete: "SEARCH_COMPLETE",
  SearchFailed: "SEARCH_FAILED"
} as const;

export type ProgressStage = (typeof ProgressStage)[keyof typeof ProgressStage];

export const SEARCH_PROGRESS_TOTAL = 6;

const progressByStage: Record<Exclude<ProgressStage, typeof ProgressStage.SearchFailed>, number> = {
  [ProgressStage.SearchStart]: 1,
  [ProgressStage.SearchResults]: 2,
  [ProgressStage.RerankComplete]: 3,
  [ProgressStage.CrawlComplete]: 4,
  [ProgressStage.CleanupComplete]: 5,
  [ProgressStage.SearchComplete]: 6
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

export function createSearchProgressReporter(extra: ProgressContext): {
  notifyStart: () => Promise<void>;
  onProgress: (event: SearchPipelineProgressEvent) => Promise<void>;
  notifyComplete: (event: Pick<SearchPipelineProgressEvent, "status" | "counts">) => Promise<void>;
  notifyFailed: (event: Omit<SearchFailureProgress, "stage">) => Promise<void>;
} {
  let completeSent = false;
  return {
    notifyStart: () => notifySearchStart(extra),
    onProgress: async (event) => {
      if (event.stage === ProgressStage.SearchComplete) {
        completeSent = true;
      }
      await notifySearchProgress(extra, event);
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
      });
    },
    notifyFailed: (event) =>
      notifyProgress(extra, ProgressStage.SearchFailed, SEARCH_PROGRESS_TOTAL, {
        stage: ProgressStage.SearchFailed,
        ...event
      })
  };
}

export async function notifySearchStart(extra: ProgressContext): Promise<void> {
  await notifyProgress(extra, ProgressStage.SearchStart, progressByStage[ProgressStage.SearchStart], {
    stage: ProgressStage.SearchStart
  });
}

async function notifySearchProgress(extra: ProgressContext, event: SearchPipelineProgressEvent): Promise<void> {
  const meta: Record<string, unknown> = {
    stage: event.stage
  };
  if (event.status) {
    meta.status = event.status;
  }
  if (event.counts) {
    meta.counts = event.counts;
  }
  await notifyProgress(extra, event.stage, progressByStage[event.stage], meta);
}

async function notifyProgress(
  extra: ProgressContext,
  stage: ProgressStage,
  progress: number,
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
      total: SEARCH_PROGRESS_TOTAL,
      message: stage,
      _meta: meta
    }
  } as ServerNotification);
}
