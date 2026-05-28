import type { RuntimeConfig } from "../config.js";
import { classifyCrawlFailure, crawlWithCrawl4ai } from "./crawl4ai-client.js";
import { cleanupUrlContent, type UrlCleanupResult } from "./url-cleanup.js";
import type {
  CrawlCandidate,
  CrawlCandidateExecutor,
  CrawledCandidate,
  UrlCrawlStatus,
  UrlCrawlPipeline
} from "./types.js";
import { validateCrawlUrl } from "./url-validation.js";

export type UrlCrawlDependencies = {
  crawlCandidate?: CrawlCandidateExecutor;
  cleanupUrlContent?: (input: {
    url: string;
    crawled: CrawledCandidate;
    config: RuntimeConfig;
  }) => Promise<UrlCleanupResult>;
};

export function createUrlCrawlPipeline(
  config: RuntimeConfig,
  dependencies: UrlCrawlDependencies = {}
): UrlCrawlPipeline {
  const crawlCandidate = dependencies.crawlCandidate ?? ((candidate) => crawlWithCrawl4ai(config, candidate));
  const cleanupContent =
    dependencies.cleanupUrlContent ??
    ((input) => cleanupUrlContent({ url: input.url, crawled: input.crawled, config: input.config }));

  return async (input, context) => {
    const { url } = validateCrawlUrl(input.url);
    const candidate: CrawlCandidate = {
      candidateId: "url-1",
      url,
      title: url,
      rank: 1,
      score: 1
    };
    const crawled = await crawlWithRetry(candidate, crawlCandidate);
    const counts = {
      crawlAttempted: 1,
      crawlSucceeded: crawled.status === "success" ? 1 : 0,
      crawlFailed: crawled.status === "failed" ? 1 : 0,
      crawlRetried: crawled.attempts > 1 ? 1 : 0,
      cleanupSucceeded: 0,
      cleanupRetained: 0,
      cleanupFiltered: 0,
      cleanupFailed: 0
    };
    await context?.onProgress?.({
      stage: "CRAWL_COMPLETE",
      counts
    });

    if (crawled.status === "failed") {
      const response = {
        schemaVersion: "v1" as const,
        status: "empty" as const,
        sourceUrl: url,
        title: crawled.title,
        meta: {
          sourceUrl: url,
          crawling: toCrawlMetadata(crawled, counts),
          cleanup: {
            status: "not_run" as const,
            retainedCount: 0,
            filterSummary: {
              removed: []
            }
          },
          counts
        }
      };
      await context?.onProgress?.({
        stage: "URL_CRAWL_COMPLETE",
        status: response.status,
        counts
      });
      return response;
    }

    let cleanup: UrlCleanupResult;
    try {
      cleanup = await cleanupContent({ url, crawled, config });
      counts.cleanupSucceeded = 1;
      counts.cleanupRetained = cleanup.metadata.retainedCount;
      counts.cleanupFiltered = cleanup.metadata.filterSummary.removed.length;
    } catch (error) {
      counts.cleanupFailed = 1;
      throw error;
    }

    const status: UrlCrawlStatus = toUrlCrawlStatus(cleanup);
    const response = {
      schemaVersion: "v1" as const,
      status,
      sourceUrl: url,
      title: cleanup.title ?? crawled.title,
      cleanedText: cleanup.cleanedText,
      meta: {
        sourceUrl: url,
        crawling: toCrawlMetadata(crawled, counts),
        cleanup: {
          ...cleanup.metadata
        },
        counts
      }
    };

    await context?.onProgress?.({
      stage: "CLEANUP_COMPLETE",
      counts
    });
    await context?.onProgress?.({
      stage: "URL_CRAWL_COMPLETE",
      status,
      counts
    });

    return response;
  };
}

function toCrawlMetadata(crawled: CrawledCandidate, counts: { crawlSucceeded: number; crawlFailed: number }) {
  return {
    attemptedCount: 1,
    succeededCount: counts.crawlSucceeded,
    failedCount: counts.crawlFailed,
    candidates: [
      {
        candidateId: crawled.candidateId,
        url: crawled.url,
        title: crawled.title,
        status: crawled.status,
        httpStatus: crawled.httpStatus,
        durationMs: crawled.durationMs,
        attempts: crawled.attempts,
        failureReason: crawled.failureReason,
        error: crawled.error
      }
    ]
  };
}

function toUrlCrawlStatus(cleanup: UrlCleanupResult): UrlCrawlStatus {
  if (cleanup.cleanedText.trim().length === 0) {
    return "empty";
  }
  if (cleanup.metadata.warnings?.some((warning) => /\b(partial|incomplete|truncated)\b/i.test(warning))) {
    return "partial";
  }
  return "complete";
}

async function crawlWithRetry(
  candidate: CrawlCandidate,
  crawlCandidate: CrawlCandidateExecutor
): Promise<CrawledCandidate> {
  const first = await attemptCrawl(candidate, crawlCandidate, 1);
  if (first.status === "success" || !isTransientFailure(first.failureReason)) {
    return first;
  }

  const second = await attemptCrawl(candidate, crawlCandidate, 2);
  return {
    ...second,
    attempts: Math.max(second.attempts, 2)
  };
}

async function attemptCrawl(
  candidate: CrawlCandidate,
  crawlCandidate: CrawlCandidateExecutor,
  attempt: number
): Promise<CrawledCandidate> {
  const startedAt = Date.now();
  try {
    const result = await crawlCandidate(candidate);
    return {
      ...result,
      attempts: Math.max(result.attempts, attempt)
    };
  } catch (error) {
    return {
      candidateId: candidate.candidateId,
      url: candidate.url,
      title: candidate.title,
      status: "failed",
      durationMs: Date.now() - startedAt,
      attempts: attempt,
      failureReason: classifyCrawlFailure(error),
      error: sanitizeError(error)
    };
  }
}

function isTransientFailure(reason: CrawledCandidate["failureReason"]): boolean {
  return reason === "timeout" || reason === "network_error" || reason === "http_error" || reason === "unknown";
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "Crawl failed";
}
