import type { RuntimeConfig } from "../config.js";
import { CleanupModelError, cleanupCandidates } from "./cleanup.js";
import { classifyCrawlFailure, crawlWithCrawl4ai } from "./crawl4ai-client.js";
import { createLocalSearchRateLimiter, createPrivacyRotationStore } from "./privacy-rotation.js";
import { rerankCandidates, type RerankResult } from "./reranker.js";
import { searchSearxng } from "./searxng-client.js";
import type {
  CrawlCandidate,
  CrawlCandidateExecutor,
  CleanupCandidatesExecutor,
  CleanupFilteredSummary,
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
  SearchPipelineProgressEvent,
  SearchPipelineResponse
} from "./types.js";

type SearchExecutor = typeof searchSearxng;
type RerankExecutor = (input: {
  query: string;
  intent?: string;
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

  return async (input, context) => {
    const notifyProgress = async (event: SearchPipelineProgressEvent) => {
      await context?.onProgress?.(event);
    };
    const candidateLimit = Math.max(input.n, config.maxResults);
    const cappedLimit = Math.min(candidateLimit, config.rerankCandidateLimit);
    const privacy = privacyRotation.current();
    localRateLimiter.consume();
    const candidates = await runSearch(config, {
      query: input.query,
      limit: cappedLimit,
      privacy
    });
    await notifyProgress({
      stage: "SEARCH_RESULTS",
      counts: {
        requested: input.n,
        searched: candidates.length
      }
    });
    const reranked = await runRerank({
      query: input.query,
      intent: input.intent,
      candidates,
      config
    });
    await notifyProgress({
      stage: "RERANK_COMPLETE",
      counts: {
        requested: input.n,
        searched: candidates.length,
        rerankedSelected: reranked.selected.length
      }
    });
    const candidatesById = new Map(candidates.map((candidate) => [candidate.candidateId, candidate]));
    const selectedPool = reranked.selected
      .slice()
      .sort((left, right) => left.rank - right.rank)
      .slice(0, config.crawlMaxPages);
    const crawlCandidates = selectedPool.map((ranking) => toCrawlCandidate(ranking, candidatesById));
    const assembly = await assembleCleanResults({
      query: input.query,
      intent: input.intent,
      requestedCount: input.n,
      selected: selectedPool,
      candidatesById,
      crawlCandidates,
      config
    }, runCrawl, runCleanup);
    const counts = toCounts({
      requestedCount: input.n,
      returnedCount: assembly.results.length,
      searchedCount: candidates.length,
      rerankedSelectedCount: selectedPool.length,
      crawled: assembly.crawled,
      cleanup: assembly.cleanup,
      fallbackCrawledCount: assembly.fallbackCrawledCount
    });
    await notifyProgress({
      stage: "CRAWL_COMPLETE",
      counts
    });
    await notifyProgress({
      stage: "CLEANUP_COMPLETE",
      counts
    });
    const status = toPipelineStatus(assembly.results.length, input.n);
    const response: SearchPipelineResponse = {
      schemaVersion: "v1",
      status,
      query: input.query,
      count: assembly.results.length,
      results: assembly.results,
      meta: {
        search: {
          upstream: "searxng",
          candidateCount: candidates.length,
          requestedCount: input.n
        },
        reranking: reranked.metadata,
        crawling: toCrawlMetadata(assembly.crawled),
        cleanup: assembly.cleanup.metadata,
        counts,
        semantic: input.intent ? { intent: input.intent } : undefined,
        debug: toDebugMetadata(config, assembly.cleanup, assembly.crawled, crawlCandidates)
      }
    };
    await notifyProgress({
      stage: "SEARCH_COMPLETE",
      status,
      counts
    });

    return response;
  };
}

type AssemblyContext = {
  query: string;
  intent?: string;
  requestedCount: number;
  selected: RerankedCandidate[];
  candidatesById: Map<string, SearchCandidate>;
  crawlCandidates: CrawlCandidate[];
  config: RuntimeConfig;
};

type AssemblyResult = {
  results: SearchPipelineResponse["results"];
  crawled: CrawledCandidate[];
  cleanup: CleanupResult;
  fallbackCrawledCount: number;
};

async function assembleCleanResults(
  context: AssemblyContext,
  crawlCandidate: CrawlCandidateExecutor,
  cleanupCandidateBatch: CleanupCandidatesExecutor
): Promise<AssemblyResult> {
  const crawled: CrawledCandidate[] = [];
  const retained: CleanupResult["retained"] = [];
  const filtered: CleanupResult["filtered"] = [];
  let cleanupModel = context.config.openaiNoiseModel ?? "";
  let fallbackCrawledCount = 0;

  const firstPass = context.crawlCandidates.slice(0, Math.min(context.requestedCount, context.config.crawlMaxPages));
  const firstPassCrawled = await crawlSelectedCandidates(firstPass, crawlCandidate, context.config);
  crawled.push(...firstPassCrawled);
  const firstPassCleanup = await cleanupCandidatesBestEffort({
    query: context.query,
    intent: context.intent,
    candidates: firstPassCrawled,
    config: context.config,
    cleanupCandidateBatch
  });
  cleanupModel = firstPassCleanup.metadata.model;
  retained.push(...firstPassCleanup.retained);
  filtered.push(...firstPassCleanup.filtered);

  let nextIndex = firstPass.length;
  while (
    retained.length < context.requestedCount &&
    nextIndex < context.crawlCandidates.length &&
    crawled.length < context.config.crawlMaxPages
  ) {
    const fallbackCandidate = context.crawlCandidates[nextIndex];
    nextIndex += 1;
    if (!fallbackCandidate) {
      break;
    }

    const fallbackCrawled = await crawlSelectedCandidates([fallbackCandidate], crawlCandidate, context.config);
    fallbackCrawledCount += fallbackCrawled.length;
    crawled.push(...fallbackCrawled);
    const fallbackCleanup = await cleanupCandidatesBestEffort({
      query: context.query,
      intent: context.intent,
      candidates: fallbackCrawled,
      config: context.config,
      cleanupCandidateBatch
    });
    cleanupModel = fallbackCleanup.metadata.model;
    retained.push(...fallbackCleanup.retained);
    filtered.push(...fallbackCleanup.filtered);
  }

  const cleanup = {
    retained,
    filtered,
    metadata: {
      status: "cleaned" as const,
      model: cleanupModel,
      retainedCount: retained.length,
      filteredSummary: summarizeFiltered(filtered)
    }
  };

  const results = cleanup.retained
    .slice(0, context.requestedCount)
    .map((item) => toPipelineResult(item, context.selected, context.candidatesById, crawled))
    .sort((left, right) => left.rank - right.rank);

  return {
    results,
    crawled,
    cleanup,
    fallbackCrawledCount
  };
}

async function cleanupCandidatesBestEffort(input: {
  query: string;
  intent?: string;
  candidates: CrawledCandidate[];
  config: RuntimeConfig;
  cleanupCandidateBatch: CleanupCandidatesExecutor;
}): Promise<CleanupResult> {
  try {
    return await input.cleanupCandidateBatch({
      query: input.query,
      intent: input.intent,
      candidates: input.candidates,
      config: input.config
    });
  } catch (error) {
    if (!(error instanceof CleanupModelError)) {
      throw error;
    }
    return cleanupFailureResult(input.candidates, input.config.openaiNoiseModel ?? "");
  }
}

function cleanupFailureResult(candidates: CrawledCandidate[], model: string): CleanupResult {
  const filtered = candidates.map((candidate) => ({
    candidateId: candidate.candidateId,
    reasonCode: "cleanup_failed" as const,
    reason: "Cleanup model failed; retry later."
  }));

  return {
    retained: [],
    filtered,
    metadata: {
      status: "cleaned",
      model,
      retainedCount: 0,
      filteredSummary: summarizeFiltered(filtered)
    }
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

function toCounts(input: {
  requestedCount: number;
  returnedCount: number;
  searchedCount: number;
  rerankedSelectedCount: number;
  crawled: CrawledCandidate[];
  cleanup: CleanupResult;
  fallbackCrawledCount: number;
}): SearchPipelineResponse["meta"]["counts"] {
  return {
    requested: input.requestedCount,
    returned: input.returnedCount,
    searched: input.searchedCount,
    rerankedSelected: input.rerankedSelectedCount,
    crawlAttempted: input.crawled.length,
    crawlSucceeded: input.crawled.filter((candidate) => candidate.status === "success").length,
    crawlFailed: input.crawled.filter((candidate) => candidate.status === "failed").length,
    crawlRetried: input.crawled.reduce((sum, candidate) => sum + Math.max(candidate.attempts - 1, 0), 0),
    fallbackCrawled: input.fallbackCrawledCount,
    cleanupRetained: input.cleanup.retained.length,
    cleanupFiltered: input.cleanup.filtered.length,
    cleanupFailed: input.cleanup.filtered.filter((candidate) => candidate.reasonCode === "cleanup_failed").length
  };
}

function summarizeFiltered(filtered: CleanupResult["filtered"]): CleanupFilteredSummary {
  const byReason: CleanupFilteredSummary["byReason"] = {};
  for (const item of filtered) {
    byReason[item.reasonCode] = (byReason[item.reasonCode] ?? 0) + 1;
  }
  return {
    total: filtered.length,
    byReason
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
    ...(retained.intentMatch ? { intentMatch: retained.intentMatch } : {}),
    ...(retained.answerSnippet ? { snippet: retained.answerSnippet } : {}),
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
      const debugMarkdown = candidate.markdownWithCitations ?? candidate.markdown ?? ""; // debug-only source text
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
