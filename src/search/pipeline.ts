import type { RuntimeConfig } from "../config.js";
import { cleanupCandidates } from "./cleanup.js";
import { classifyCrawlFailure, crawlWithCrawl4ai } from "./crawl4ai-client.js";
import { createLocalSearchRateLimiter, createPrivacyRotationStore } from "./privacy-rotation.js";
import { rerankCandidates, type RerankResult } from "./reranker.js";
import { searchSearxng } from "./searxng-client.js";
import type {
  CrawlCandidate,
  CrawlCandidateExecutor,
  CleanupCandidatesExecutor,
  CleanupResult,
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
  cleanupCandidates?: CleanupCandidatesExecutor;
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
  const runCleanup =
    dependencies.cleanupCandidates ??
    ((input) => cleanupCandidates({ query: input.query, candidates: input.candidates, config: input.config }));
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
    const cleanup = await runCleanup({
      query: input.query,
      candidates: crawled,
      config
    });
    const results = cleanup.retained.map((retained) => toPipelineResult(retained, selected, candidatesById, crawled));

    return {
      status: toPipelineStatus(results.length, input.n),
      query: input.query,
      count: results.length,
      results,
      meta: {
        search: {
          upstream: "searxng",
          candidateCount: candidates.length,
          requestedCount: input.n
        },
        reranking: reranked.metadata,
        crawling: toCrawlMetadata(crawled),
        cleanup: cleanup.metadata,
        debug: toDebugMetadata(config, cleanup, crawled, crawlCandidates)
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
  retained: CleanupResult["retained"][number],
  selected: RerankedCandidate[],
  candidatesById: Map<string, SearchCandidate>,
  crawled: CrawledCandidate[]
): SearchPipelineResponse["results"][number] {
  const ranking = requireRanking(selected, retained.candidateId);
  const candidate = requireCandidate(candidatesById, ranking.candidateId);
  const crawledCandidate = requireCrawledCandidate(crawled, ranking.candidateId);

  return {
    rank: ranking.rank,
    title: candidate.title,
    url: candidate.url,
    snippet: candidate.snippet,
    evidenceExcerpt: retained.evidenceExcerpt,
    citationUrl: retained.citationUrl,
    source: "searxng",
    score: ranking.score,
    crawlStatus: crawledCandidate.status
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

function requireRanking(selected: RerankedCandidate[], candidateId: string): RerankedCandidate {
  const ranking = selected.find((item) => item.candidateId === candidateId);
  if (!ranking) {
    throw new Error(`Cleaned candidate ${candidateId} was not found in selected reranked candidates`);
  }
  return ranking;
}

function requireCrawledCandidate(candidates: CrawledCandidate[], candidateId: string): CrawledCandidate {
  const candidate = candidates.find((item) => item.candidateId === candidateId);
  if (!candidate) {
    throw new Error(`Cleaned candidate ${candidateId} was not found in crawled candidates`);
  }
  return candidate;
}

function toPipelineStatus(resultCount: number, requestedCount: number): SearchPipelineResponse["status"] {
  if (resultCount >= requestedCount) {
    return "complete";
  }
  if (resultCount > 0) {
    return "partial";
  }
  return "empty";
}

function toDebugMetadata(
  config: RuntimeConfig,
  cleanup: CleanupResult,
  crawled: CrawledCandidate[],
  crawlCandidates: CrawlCandidate[]
): SearchPipelineResponse["meta"]["debug"] {
  if (!config.debugMetadataEnabled) {
    return undefined;
  }

  const retainedIds = new Set(cleanup.retained.map((item) => item.candidateId));
  const cleanedContent = crawled
    .filter((candidate) => retainedIds.has(candidate.candidateId))
    .map((candidate) => {
      const debugMarkdown = candidate.markdownWithCitations ?? candidate.markdown ?? "";
      return {
        candidateId: candidate.candidateId,
        markdown: truncate(debugMarkdown, config.cleanDebugContentMaxChars)
      };
    });

  return {
    crawlCandidates,
    filteredCandidates: cleanup.filtered.length > 0 ? cleanup.filtered : undefined,
    cleanedContent
  };
}

function truncate(value: string, maxChars: number): string {
  return value.length > maxChars ? value.slice(0, maxChars) : value;
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "unknown crawl error";
}

export type { SearchInput, SearchPipeline, SearchPipelineResponse };
