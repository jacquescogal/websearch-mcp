export type SearchInput = {
  query: string;
  n: number;
  intent?: string;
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
  title: string;
  url: string;
  snippet: string;
  evidenceExcerpt: string;
  citationUrl: string;
  source: "searxng";
  score?: number;
  crawlStatus: CrawlStatus;
  intentMatch?: IntentMatch;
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

export type IntentMatch = "high" | "medium" | "low";

export type SearchSemanticMetadata = {
  intent: string;
  generatedQuery?: {
    query: string;
    rationale: string;
    model: string;
  };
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
  markdownWithCitations?: string; // debug-only source text
  referencesMarkdown?: string;
  cleanedHtml?: string; // debug-only source text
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

export type CleanupReasonCode =
  | "duplicate"
  | "irrelevant"
  | "unsafe"
  | "restricted"
  | "boilerplate"
  | "low_information"
  | "crawl_failed"
  | "cleanup_failed";

export type RetainedCleanupDecision = {
  candidateId: string;
  answerSnippet?: string;
  evidenceExcerpt: string;
  citationUrl: string;
  qualityScore: number;
  intentMatch?: IntentMatch;
  reason: string;
};

export type FilteredCleanupDecision = {
  candidateId: string;
  reasonCode: CleanupReasonCode;
  reason: string;
};

export type CleanupFilteredSummary = {
  total: number;
  byReason: Partial<Record<CleanupReasonCode, number>>;
};

export type CleanupMetadata = {
  status: "cleaned";
  model: string;
  retainedCount: number;
  filteredSummary: CleanupFilteredSummary;
};

export type CleanupResult = {
  retained: RetainedCleanupDecision[];
  filtered: FilteredCleanupDecision[];
  metadata: CleanupMetadata;
};

export type CleanupCandidatesExecutor = (input: {
  query: string;
  intent?: string;
  candidates: CrawledCandidate[];
  config: import("../config.js").RuntimeConfig;
}) => Promise<CleanupResult>;

export type SearchPipelineStatus = "complete" | "partial" | "empty";

export type SearchDebugMetadata = {
  crawlCandidates?: CrawlCandidate[];
  filteredCandidates?: FilteredCleanupDecision[];
  cleanedContent?: Array<{
    candidateId: string;
    markdown: string;
  }>;
};

export type SearchPipelineCounts = {
  requested: number;
  returned: number;
  searched: number;
  rerankedSelected: number;
  crawlAttempted: number;
  crawlSucceeded: number;
  crawlFailed: number;
  crawlRetried: number;
  fallbackCrawled: number;
  cleanupRetained: number;
  cleanupFiltered: number;
  cleanupFailed: number;
};

export type SearchPipelineResponse = {
  schemaVersion: "v1";
  status: SearchPipelineStatus;
  query: string;
  count: number;
  results: SearchPipelineResult[];
  meta: {
    search: {
      upstream: "searxng";
      candidateCount: number;
      requestedCount: number;
    };
    reranking: RerankMetadata;
    crawling: CrawlMetadata;
    cleanup: CleanupMetadata;
    counts: SearchPipelineCounts;
    semantic?: SearchSemanticMetadata;
    debug?: SearchDebugMetadata;
  };
};

export type UrlCrawlInput = {
  url: string;
};

export type UrlCrawlStatus = "complete" | "partial" | "empty";

export type UrlCrawlCounts = {
  crawlAttempted: number;
  crawlSucceeded: number;
  crawlFailed: number;
  crawlRetried: number;
  cleanupSucceeded: number;
  cleanupRetained: number;
  cleanupFiltered: number;
  cleanupFailed: number;
};

export type UrlCleanupRemovedItem = {
  reasonCode: string;
  description: string;
};

export type UrlCrawlMetadata = {
  sourceUrl: string;
  crawling: CrawlMetadata;
  cleanup: {
    status: "not_run" | "cleaned";
    model?: string;
    retainedCount: number;
    filterSummary: {
      removed: UrlCleanupRemovedItem[];
    };
    warnings?: string[];
  };
  counts: UrlCrawlCounts;
};

export type UrlCrawlResponse = {
  schemaVersion: "v1";
  status: UrlCrawlStatus;
  sourceUrl: string;
  title?: string;
  markdown?: string;
  cleanedText?: string;
  meta: UrlCrawlMetadata;
};

export type UrlCrawlProgressStage = "CRAWL_COMPLETE" | "CLEANUP_COMPLETE" | "URL_CRAWL_COMPLETE";

export type UrlCrawlProgressEvent = {
  stage: UrlCrawlProgressStage;
  status?: UrlCrawlStatus;
  counts?: Partial<UrlCrawlCounts>;
};

export type UrlCrawlContext = {
  onProgress?: (event: UrlCrawlProgressEvent) => void | Promise<void>;
};

export type UrlCrawlPipeline = (input: UrlCrawlInput, context?: UrlCrawlContext) => Promise<UrlCrawlResponse>;

export type SearchPipelineProgressStage =
  | "SEARCH_RESULTS"
  | "RERANK_COMPLETE"
  | "CRAWL_COMPLETE"
  | "CLEANUP_COMPLETE"
  | "SEARCH_COMPLETE";

export type SearchPipelineProgressEvent = {
  stage: SearchPipelineProgressStage;
  status?: SearchPipelineStatus;
  counts?: Partial<SearchPipelineCounts>;
};

export type SearchPipelineContext = {
  onProgress?: (event: SearchPipelineProgressEvent) => void | Promise<void>;
};

export type SearchPipeline = (input: SearchInput, context?: SearchPipelineContext) => Promise<SearchPipelineResponse>;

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
