import type { RuntimeConfig } from "../config.js";
import { searchSearxng } from "./searxng-client.js";
import type { SearchCandidate, SearchInput, SearchPipeline, SearchPipelineResponse } from "./types.js";

export function createSearchPipeline(config: RuntimeConfig): SearchPipeline {
  return async (input) => {
    const candidateLimit = Math.max(input.n, config.maxResults);
    const cappedLimit = Math.min(candidateLimit, config.rerankCandidateLimit);
    const candidates = await searchSearxng(config, {
      query: input.query,
      limit: cappedLimit
    });
    const results = candidates.slice(0, input.n).map(toPipelineResult);

    return {
      query: input.query,
      count: results.length,
      results,
      meta: {
        search: {
          upstream: "searxng",
          candidateCount: candidates.length,
          requestedCount: input.n
        }
      }
    };
  };
}

function toPipelineResult(candidate: SearchCandidate, index: number): SearchPipelineResponse["results"][number] {
  return {
    rank: index + 1,
    candidateId: candidate.candidateId,
    title: candidate.title,
    url: candidate.url,
    snippet: candidate.snippet,
    source: "searxng"
  };
}

export type { SearchInput, SearchPipeline, SearchPipelineResponse };
