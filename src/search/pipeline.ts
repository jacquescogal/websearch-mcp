import type { RuntimeConfig } from "../config.js";
import { createLocalSearchRateLimiter, createPrivacyRotationStore } from "./privacy-rotation.js";
import { rerankCandidates, type RerankResult } from "./reranker.js";
import { searchSearxng } from "./searxng-client.js";
import type {
  CrawlCandidate,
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
  privacyRotation?: PrivacyRotationStore;
  localRateLimiter?: LocalRateLimiter;
};

export function createSearchPipeline(
  config: RuntimeConfig,
  dependencies: SearchPipelineDependencies = {}
): SearchPipeline {
  const runSearch = dependencies.searchSearxng ?? searchSearxng;
  const runRerank = dependencies.rerankCandidates ?? rerankCandidates;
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
    const results = selected.map((ranking) => toPipelineResult(ranking, candidatesById));
    const crawlCandidates = selected.map((ranking) => toCrawlCandidate(ranking, candidatesById));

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
        reranking: reranked.metadata
      }
    };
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

export type { SearchInput, SearchPipeline, SearchPipelineResponse };
