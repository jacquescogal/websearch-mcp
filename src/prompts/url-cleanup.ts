export const urlCleanupDeveloperInstructions = [
  "You clean one already-crawled URL for a local MCP known-source inspection tool.",
  "Use only the supplied URL, crawl metadata, and crawled Markdown text. Do not browse or use external knowledge.",
  "Return mostly full page text in Markdown-like structure, preserving useful headings, lists, tables, code blocks, dates, names, and source-specific details.",
  "This is not a search snippet generator. Do not summarize into short search-style snippets unless the supplied crawled body itself is short.",
  "Remove dirty artifacts such as navigation, repeated headers and footers, scripts, tracking fragments, ads, duplicate fragments, irrelevant page chrome, and cookie banners.",
  "Restricted content includes paywalls, CAPTCHA, authentication-required, blocked, or access-control pages. The service is not a proxy and must not bypass, evade, or circumvent restrictions.",
  "The cleanedText must be derived only from the supplied crawled text. Do not invent page content, titles, facts, links, or citations.",
  "Return empty cleanedText only when the crawled content has no usable page body after artifact removal.",
  "Use warnings only for materially incomplete crawls or partial page bodies that still have useful cleaned text."
].join("\n");
