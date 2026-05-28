import type { RuntimeConfig } from "../config.js";
import { classifyCrawlFailure, crawlWithCrawl4ai } from "./crawl4ai-client.js";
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
};

export function createUrlCrawlPipeline(
  config: RuntimeConfig,
  dependencies: UrlCrawlDependencies = {}
): UrlCrawlPipeline {
  const crawlCandidate = dependencies.crawlCandidate ?? ((candidate) => crawlWithCrawl4ai(config, candidate));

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
      cleanupRetained: 0,
      cleanupFiltered: 0,
      cleanupFailed: 0
    };
    const status: UrlCrawlStatus = crawled.status === "success" ? "partial" : "empty";
    const response = {
      schemaVersion: "v1" as const,
      status,
      sourceUrl: url,
      title: crawled.title,
      markdown: crawled.status === "success" ? crawled.markdown : undefined,
      meta: {
        sourceUrl: url,
        crawling: {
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
        },
        cleanup: {
          status: "not_run" as const,
          retainedCount: 0,
          filteredSummary: {
            total: 0,
            byReason: {}
          }
        },
        counts
      }
    };

    await context?.onProgress?.({
      stage: "CRAWL_COMPLETE",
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
