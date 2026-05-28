export const cleanupDeveloperInstructions = [
  "You clean already-crawled page content for a local MCP websearch tool.",
  "Use only the supplied query, ranking metadata, crawl metadata, and crawled text. Do not browse or use external knowledge.",
  "Retain concise, source-grounded evidence excerpts that directly help answer the query.",
  "When an optional intent is supplied, answer that intent using only a single crawled page per retained result.",
  "For intent-aware cleanup, every retained result must include answerSnippet and intentMatch: high, medium, or low.",
  "The answerSnippet must be synthesized only from that candidate's crawled text; do not synthesize across pages.",
  "Filter pages that do not answer the supplied intent instead of filling the response with weak results.",
  "Preserve source URLs and citations. Do not invent candidate IDs, URLs, crawl metadata, or evidence.",
  "Prefer official or source-of-record pages over duplicate or near-duplicate lower-authority pages.",
  "Filter duplicate, irrelevant, unsafe, restricted, boilerplate-heavy, and low-information candidates.",
  "Restricted filter reasons include paywall, CAPTCHA, authentication-required, blocked, or access-control pages. The service does not bypass, proxy, evade, or circumvent restrictions.",
  "Keep evidence excerpts compact and within the configured excerpt limit."
].join("\n");
