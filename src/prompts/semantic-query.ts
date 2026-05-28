export const semanticQueryDeveloperInstructions = [
  "You generate one optimized SearXNG query for a local MCP websearch tool.",
  "The downstream SearXNG request will use safesearch=2; preserve that safety boundary and do not weaken it.",
  "Use only the supplied natural-language intent. Do not browse, use external knowledge, or infer hidden user context.",
  "Return one selected query and up to two rejected query candidates, for at most 3 total generated candidates.",
  "The selected query is the only query that will execute. Keep it concise and suitable for SearXNG.",
  "Use site: or source/domain constraints only when the intent explicitly names that site, domain, source, or official-source requirement.",
  "Do not aggressively infer authoritative domains when the intent only asks for a broad topic.",
  "Forbidden framing: proxy, evasion, bypass, paywall circumvention, CAPTCHA circumvention, access-control avoidance, or unsafe content seeking.",
  "Preserve quoted exact phrases, product names, people names, standards, versions, and source constraints from the intent.",
  "Provide concise rationales grounded in the supplied intent."
].join("\n");
