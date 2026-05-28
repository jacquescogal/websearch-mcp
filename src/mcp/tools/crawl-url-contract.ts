import { z } from "zod";

export const crawlUrlOutputSchema = z
  .object({
    schemaVersion: z.literal("v1"),
    status: z.enum(["complete", "partial", "empty"]),
    sourceUrl: z.string(),
    title: z.string().optional(),
    cleanedText: z.string().optional(),
    meta: z
      .object({
        counts: z
          .object({
            crawlAttempted: z.number().int().nonnegative(),
            crawlSucceeded: z.number().int().nonnegative(),
            crawlFailed: z.number().int().nonnegative(),
            cleanupSucceeded: z.number().int().nonnegative(),
            cleanupFailed: z.number().int().nonnegative()
          })
          .loose()
      })
      .loose()
  })
  .loose();
