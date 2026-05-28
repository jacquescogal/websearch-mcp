import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";

import {
  CleanupConfigurationError,
  CleanupInvariantError,
  CleanupModelError
} from "../search/cleanup.js";
import {
  RerankConfigurationError,
  RerankInvariantError,
  RerankModelError
} from "../search/reranker.js";
import {
  SemanticQueryConfigurationError,
  SemanticQueryInvariantError,
  SemanticQueryModelError
} from "../search/semantic-query.js";
import {
  UrlCleanupConfigurationError,
  UrlCleanupInvariantError,
  UrlCleanupModelError
} from "../search/url-cleanup.js";
import { UrlValidationError } from "../search/url-validation.js";

export const WebsearchErrorCode = {
  RerankConfigError: "RERANK_CONFIG_ERROR",
  RerankModelError: "RERANK_MODEL_ERROR",
  RerankOutputInvalid: "RERANK_OUTPUT_INVALID",
  CleanupConfigError: "CLEANUP_CONFIG_ERROR",
  CleanupModelError: "CLEANUP_MODEL_ERROR",
  CleanupOutputInvalid: "CLEANUP_OUTPUT_INVALID",
  QueryGenerationConfigError: "QUERY_GENERATION_CONFIG_ERROR",
  QueryGenerationModelError: "QUERY_GENERATION_MODEL_ERROR",
  QueryGenerationOutputInvalid: "QUERY_GENERATION_OUTPUT_INVALID",
  SearchBackendError: "SEARCH_BACKEND_ERROR",
  CrawlBackendError: "CRAWL_BACKEND_ERROR",
  UrlValidationError: "URL_VALIDATION_ERROR",
  UrlCrawlBackendError: "URL_CRAWL_BACKEND_ERROR",
  UrlCleanupConfigError: "URL_CLEANUP_CONFIG_ERROR",
  UrlCleanupModelError: "URL_CLEANUP_MODEL_ERROR",
  UrlCleanupOutputInvalid: "URL_CLEANUP_OUTPUT_INVALID",
  PrivacyRotationError: "PRIVACY_ROTATION_ERROR",
  RateLimited: "RATE_LIMITED",
  UnknownSearchError: "UNKNOWN_SEARCH_ERROR"
} as const;

export type WebsearchErrorCode = (typeof WebsearchErrorCode)[keyof typeof WebsearchErrorCode];

export type WebsearchErrorStage =
  | "validation"
  | "search"
  | "query_generation"
  | "rerank"
  | "crawl"
  | "cleanup"
  | "privacy"
  | "rate_limit"
  | "unknown";

export type WebsearchErrorData = {
  errorCode: WebsearchErrorCode;
  stage: WebsearchErrorStage;
  retryable: boolean;
  safeMessage: string;
};

type ErrorMapping = {
  errorCode: WebsearchErrorCode;
  stage: WebsearchErrorStage;
  retryable: boolean;
  safeMessage: string;
};

export function toMcpSearchError(error: unknown, fallbackStage: WebsearchErrorStage): McpError {
  const mapping = classifySearchError(error, fallbackStage);
  const data: WebsearchErrorData = {
    errorCode: mapping.errorCode,
    stage: mapping.stage,
    retryable: mapping.retryable,
    safeMessage: mapping.safeMessage
  };
  return new McpError(ErrorCode.InternalError, mapping.safeMessage, data);
}

export function toMcpUrlCrawlError(error: unknown, fallbackStage: WebsearchErrorStage): McpError {
  const mapping = classifyUrlCrawlError(error, fallbackStage);
  const data: WebsearchErrorData = {
    errorCode: mapping.errorCode,
    stage: mapping.stage,
    retryable: mapping.retryable,
    safeMessage: mapping.safeMessage
  };
  return new McpError(ErrorCode.InternalError, mapping.safeMessage, data);
}

function classifyUrlCrawlError(error: unknown, fallbackStage: WebsearchErrorStage): ErrorMapping {
  if (error instanceof UrlValidationError) {
    return {
      errorCode: WebsearchErrorCode.UrlValidationError,
      stage: "validation",
      retryable: false,
      safeMessage: "URL validation failed."
    };
  }
  if (error instanceof UrlCleanupConfigurationError) {
    return {
      errorCode: WebsearchErrorCode.UrlCleanupConfigError,
      stage: "cleanup",
      retryable: false,
      safeMessage: "URL cleanup is not configured for this server."
    };
  }
  if (error instanceof UrlCleanupModelError) {
    return {
      errorCode: WebsearchErrorCode.UrlCleanupModelError,
      stage: "cleanup",
      retryable: true,
      safeMessage: "URL cleanup failed; retry later."
    };
  }
  if (error instanceof UrlCleanupInvariantError) {
    return {
      errorCode: WebsearchErrorCode.UrlCleanupOutputInvalid,
      stage: "cleanup",
      retryable: false,
      safeMessage: "URL cleanup returned invalid output."
    };
  }

  const message = getMessage(error);
  if (/crawl4ai|crawl|fetch|network|timeout|HTTP \d+/i.test(message) && fallbackStage === "crawl") {
    return {
      errorCode: WebsearchErrorCode.UrlCrawlBackendError,
      stage: "crawl",
      retryable: true,
      safeMessage: "URL crawl backend failed; retry later."
    };
  }

  return {
    errorCode: WebsearchErrorCode.UnknownSearchError,
    stage: fallbackStage,
    retryable: false,
    safeMessage: "URL crawl failed before results could be returned."
  };
}

function classifySearchError(error: unknown, fallbackStage: WebsearchErrorStage): ErrorMapping {
  if (error instanceof RerankConfigurationError) {
    return {
      errorCode: WebsearchErrorCode.RerankConfigError,
      stage: "rerank",
      retryable: false,
      safeMessage: "Reranking is not configured for this server."
    };
  }
  if (error instanceof RerankModelError) {
    return {
      errorCode: WebsearchErrorCode.RerankModelError,
      stage: "rerank",
      retryable: true,
      safeMessage: "Reranking failed; retry later."
    };
  }
  if (error instanceof RerankInvariantError) {
    return {
      errorCode: WebsearchErrorCode.RerankOutputInvalid,
      stage: "rerank",
      retryable: false,
      safeMessage: "Reranking returned invalid output."
    };
  }
  if (error instanceof CleanupConfigurationError) {
    return {
      errorCode: WebsearchErrorCode.CleanupConfigError,
      stage: "cleanup",
      retryable: false,
      safeMessage: "Cleanup is not configured for this server."
    };
  }
  if (error instanceof CleanupModelError) {
    return {
      errorCode: WebsearchErrorCode.CleanupModelError,
      stage: "cleanup",
      retryable: true,
      safeMessage: "Cleanup failed; retry later."
    };
  }
  if (error instanceof CleanupInvariantError) {
    return {
      errorCode: WebsearchErrorCode.CleanupOutputInvalid,
      stage: "cleanup",
      retryable: false,
      safeMessage: "Cleanup returned invalid output."
    };
  }
  if (error instanceof SemanticQueryConfigurationError) {
    return {
      errorCode: WebsearchErrorCode.QueryGenerationConfigError,
      stage: "query_generation",
      retryable: false,
      safeMessage: "Semantic query generation is not configured for this server."
    };
  }
  if (error instanceof SemanticQueryModelError) {
    return {
      errorCode: WebsearchErrorCode.QueryGenerationModelError,
      stage: "query_generation",
      retryable: true,
      safeMessage: "Semantic query generation failed; retry later."
    };
  }
  if (error instanceof SemanticQueryInvariantError) {
    return {
      errorCode: WebsearchErrorCode.QueryGenerationOutputInvalid,
      stage: "query_generation",
      retryable: false,
      safeMessage: "Semantic query generation returned invalid output."
    };
  }

  const message = getMessage(error);
  if (/rate limit/i.test(message)) {
    return {
      errorCode: WebsearchErrorCode.RateLimited,
      stage: "rate_limit",
      retryable: true,
      safeMessage: "Local search rate limit exceeded; retry later."
    };
  }
  if (/privacy rotation/i.test(message)) {
    return {
      errorCode: WebsearchErrorCode.PrivacyRotationError,
      stage: "privacy",
      retryable: false,
      safeMessage: "Local privacy rotation state is unavailable."
    };
  }
  if (/crawl4ai|crawl/i.test(message)) {
    return {
      errorCode: WebsearchErrorCode.CrawlBackendError,
      stage: "crawl",
      retryable: true,
      safeMessage: "Crawling failed; retry later."
    };
  }
  if (/searxng|search backend|fetch|network|timeout|HTTP \d+/i.test(message) && fallbackStage === "search") {
    return {
      errorCode: WebsearchErrorCode.SearchBackendError,
      stage: "search",
      retryable: true,
      safeMessage: "Search backend failed; retry later."
    };
  }

  return {
    errorCode: WebsearchErrorCode.UnknownSearchError,
    stage: fallbackStage,
    retryable: false,
    safeMessage: "Search failed before results could be returned."
  };
}

function getMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return String(error);
}
