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
  score?: number;
  rankReason?: string;
};

export type RerankedCandidate = {
  candidateId: string;
  rank: number;
  score: number;
  reason: string;
  evidence: string[];
};

export type RejectedCandidate = {
  candidateId: string;
  reasonCode: "duplicate" | "irrelevant" | "unsafe" | "low_information" | "search_artifact";
  reason: string;
};

export type RerankMetadata = {
  status: "ranked";
  model: string;
  candidateCount: number;
  selected: RerankedCandidate[];
  rejected: RejectedCandidate[];
};

export type CrawlCandidate = {
  candidateId: string;
  url: string;
  title: string;
  rank: number;
  score: number;
};

export type CrawlStatus = "success" | "failed";

export type CrawlFailureReason =
  | "timeout"
  | "http_error"
  | "invalid_response"
  | "network_error"
  | "restricted"
  | "unknown";

export type CrawledCandidate = {
  candidateId: string;
  url: string;
  title: string;
  status: CrawlStatus;
  markdown?: string;
  markdownWithCitations?: string;
  referencesMarkdown?: string;
  cleanedHtml?: string;
  httpStatus?: number;
  durationMs: number;
  attempts: number;
  failureReason?: CrawlFailureReason;
  error?: string;
};

export type CrawlMetadataCandidate = {
  candidateId: string;
  url: string;
  title: string;
  status: CrawlStatus;
  httpStatus?: number;
  durationMs: number;
  attempts: number;
  failureReason?: CrawlFailureReason;
  error?: string;
};

export type CrawlMetadata = {
  attemptedCount: number;
  succeededCount: number;
  failedCount: number;
  candidates: CrawlMetadataCandidate[];
};

export type CrawlCandidateExecutor = (candidate: CrawlCandidate) => Promise<CrawledCandidate>;

export type SearchPipelineResponse = {
  query: string;
  count: number;
  results: SearchPipelineResult[];
  crawlCandidates: CrawlCandidate[];
  meta: {
    search: {
      upstream: "searxng";
      candidateCount: number;
      requestedCount: number;
    };
    reranking: RerankMetadata;
    crawling: CrawlMetadata;
  };
};

export type SearchPipeline = (input: SearchInput) => Promise<SearchPipelineResponse>;

export type PrivacyRotationState = {
  bucket: number;
  generationId: string;
  sessionId: string;
  cookieJarId: string;
  userAgentProfile: string;
  cacheNamespace: string;
  delayMs: number;
};

export type PrivacyRotationStore = {
  current(now?: Date | number): PrivacyRotationState;
};

export type LocalRateLimiter = {
  consume(now?: Date | number): void;
};
