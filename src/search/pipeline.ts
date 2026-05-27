import type { RuntimeConfig } from "../config.js";
import { classifyCrawlFailure, crawlWithCrawl4ai } from "./crawl4ai-client.js";
import { createLocalSearchRateLimiter, createPrivacyRotationStore } from "./privacy-rotation.js";
import { rerankCandidates, type RerankResult } from "./reranker.js";
import { searchSearxng } from "./searxng-client.js";
import type {
  CrawlCandidate,
  CrawlCandidateExecutor,
  CrawledCandidate,
  CrawlMetadata,
  CrawlMetadataCandidate,
  LocalRateLimiter,
  PrivacyRotationStore,
  RerankedCandidate,
  SearchCandidate,
  SearchInput,
  SearchPipeline,
  SearchPipelineResponse
} from "./types.js";

type SearchExecutor = typeof searchSearxng;
type RerankExecutor = (input: {
  query: string;
  candidates: SearchCandidate[];
  config: RuntimeConfig;
}) => Promise<RerankResult>;

export type SearchPipelineDependencies = {
  searchSearxng?: SearchExecutor;
  rerankCandidates?: RerankExecutor;
  crawlCandidate?: CrawlCandidateExecutor;
  privacyRotation?: PrivacyRotationStore;
  localRateLimiter?: LocalRateLimiter;
};

export function createSearchPipeline(
  config: RuntimeConfig,
  dependencies: SearchPipelineDependencies = {}
): SearchPipeline {
  const runSearch = dependencies.searchSearxng ?? searchSearxng;
  const runRerank = dependencies.rerankCandidates ?? rerankCandidates;
  const runCrawl = dependencies.crawlCandidate ?? ((candidate) => crawlWithCrawl4ai(config, candidate));
  const privacyRotation = dependencies.privacyRotation ?? createPrivacyRotationStore(config);
  const localRateLimiter = dependencies.localRateLimiter ?? createLocalSearchRateLimiter(config);

  return async (input) => {
    const candidateLimit = Math.max(input.n, config.maxResults);
    const cappedLimit = Math.min(candidateLimit, config.rerankCandidateLimit);
    const privacy = privacyRotation.current();
    localRateLimiter.consume();
    const candidates = await runSearch(config, {
      query: input.query,
      limit: cappedLimit,
      privacy
    });
    const reranked = await runRerank({
      query: input.query,
      candidates,
      config
    });
    const candidatesById = new Map(candidates.map((candidate) => [candidate.candidateId, candidate]));
    const selected = reranked.selected
      .slice()
      .sort((left, right) => left.rank - right.rank)
      .slice(0, input.n);
    const crawlCandidates = selected.map((ranking) => toCrawlCandidate(ranking, candidatesById));
    const crawled = await crawlSelectedCandidates(crawlCandidates.slice(0, config.crawlMaxPages), runCrawl, config);
    const successfulCrawlIds = new Set(
      crawled.filter((candidate) => candidate.status === "success").map((candidate) => candidate.candidateId)
    );
    const results = selected
      .filter((ranking) => successfulCrawlIds.has(ranking.candidateId))
      .map((ranking) => toPipelineResult(ranking, candidatesById));

    return {
      query: input.query,
      count: results.length,
      results,
      crawlCandidates,
      meta: {
        search: {
          upstream: "searxng",
          candidateCount: candidates.length,
          requestedCount: input.n
        },
        reranking: reranked.metadata,
        crawling: toCrawlMetadata(crawled)
      }
    };
  };
}

async function crawlSelectedCandidates(
  candidates: CrawlCandidate[],
  crawlCandidate: CrawlCandidateExecutor,
  config: RuntimeConfig
): Promise<CrawledCandidate[]> {
  return runBounded(candidates, config.crawlConcurrency, (candidate) => crawlWithRetry(candidate, crawlCandidate));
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
  if (second.status === "failed") {
    return {
      ...second,
      attempts: Math.max(second.attempts, 2)
    };
  }
  return second;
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

async function runBounded<TInput, TOutput>(
  inputs: TInput[],
  concurrency: number,
  worker: (input: TInput) => Promise<TOutput>
): Promise<TOutput[]> {
  const results = new Array<TOutput>(inputs.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < inputs.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(inputs[index] as TInput);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, inputs.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

function toCrawlMetadata(candidates: CrawledCandidate[]): CrawlMetadata {
  const metadataCandidates = candidates.map(toCrawlMetadataCandidate);
  return {
    attemptedCount: candidates.length,
    succeededCount: candidates.filter((candidate) => candidate.status === "success").length,
    failedCount: candidates.filter((candidate) => candidate.status === "failed").length,
    candidates: metadataCandidates
  };
}

function toCrawlMetadataCandidate(candidate: CrawledCandidate): CrawlMetadataCandidate {
  return {
    candidateId: candidate.candidateId,
    url: candidate.url,
    title: candidate.title,
    status: candidate.status,
    httpStatus: candidate.httpStatus,
    durationMs: candidate.durationMs,
    attempts: candidate.attempts,
    failureReason: candidate.failureReason,
    error: candidate.error
  };
}

function toPipelineResult(
  ranking: RerankedCandidate,
  candidatesById: Map<string, SearchCandidate>
): SearchPipelineResponse["results"][number] {
  const candidate = requireCandidate(candidatesById, ranking.candidateId);

  return {
    rank: ranking.rank,
    candidateId: candidate.candidateId,
    title: candidate.title,
    url: candidate.url,
    snippet: candidate.snippet,
    source: "searxng",
    score: ranking.score,
    rankReason: ranking.reason
  };
}

function toCrawlCandidate(
  ranking: RerankedCandidate,
  candidatesById: Map<string, SearchCandidate>
): CrawlCandidate {
  const candidate = requireCandidate(candidatesById, ranking.candidateId);

  return {
    candidateId: candidate.candidateId,
    url: candidate.url,
    title: candidate.title,
    rank: ranking.rank,
    score: ranking.score
  };
}

function requireCandidate(candidatesById: Map<string, SearchCandidate>, candidateId: string): SearchCandidate {
  const candidate = candidatesById.get(candidateId);
  if (!candidate) {
    throw new Error(`Reranked candidate ${candidateId} was not found in SearXNG candidates`);
  }
  return candidate;
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "unknown crawl error";
}

export type { SearchInput, SearchPipeline, SearchPipelineResponse };
