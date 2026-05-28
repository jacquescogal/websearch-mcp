import { z } from "zod";

const resultSchema = z.object({
  rank: z.number().int().positive(),
  title: z.string(),
  url: z.string(),
  snippet: z.string(),
  evidenceExcerpt: z.string(),
  citationUrl: z.string(),
  source: z.literal("searxng"),
  score: z.number().optional(),
  crawlStatus: z.enum(["success", "failed"]),
  intentMatch: z.enum(["high", "medium", "low"]).optional()
});

const countsSchema = z.object({
  requested: z.number().int().nonnegative(),
  returned: z.number().int().nonnegative(),
  searched: z.number().int().nonnegative(),
  rerankedSelected: z.number().int().nonnegative(),
  crawlAttempted: z.number().int().nonnegative(),
  crawlSucceeded: z.number().int().nonnegative(),
  crawlFailed: z.number().int().nonnegative(),
  crawlRetried: z.number().int().nonnegative(),
  fallbackCrawled: z.number().int().nonnegative(),
  cleanupRetained: z.number().int().nonnegative(),
  cleanupFiltered: z.number().int().nonnegative(),
  cleanupFailed: z.number().int().nonnegative()
});

export const searchOutputSchema = z
  .object({
    schemaVersion: z.literal("v1"),
    status: z.enum(["complete", "partial", "empty"]),
    query: z.string(),
    count: z.number().int().nonnegative(),
    results: z.array(resultSchema),
    meta: z
      .object({
        counts: countsSchema
      })
      .loose()
  })
  .loose();
