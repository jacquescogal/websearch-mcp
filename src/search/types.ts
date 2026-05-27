export type SearchInput = {
  query: string;
  n: number;
};

export type SearchCandidate = {
  candidateId: string;
  title: string;
  url: string;
  snippet: string;
  source: {
    upstream: "searxng";
    engine?: string;
    engines?: string[];
    category?: string;
    score?: number;
  };
  position: number;
};

export type SearchPipelineResult = {
  rank: number;
  candidateId: string;
  title: string;
  url: string;
  snippet: string;
  source: "searxng";
};

export type SearchPipelineResponse = {
  query: string;
  count: number;
  results: SearchPipelineResult[];
  meta: {
    search: {
      upstream: "searxng";
      candidateCount: number;
      requestedCount: number;
    };
  };
};

export type SearchPipeline = (input: SearchInput) => Promise<SearchPipelineResponse>;
