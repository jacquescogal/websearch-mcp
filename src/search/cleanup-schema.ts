import { z } from "zod";

export const cleanupReasonCodeSchema = z.enum([
  "duplicate",
  "irrelevant",
  "unsafe",
  "restricted",
  "boilerplate",
  "low_information",
  "crawl_failed",
  "cleanup_failed"
]);

export const intentMatchSchema = z.enum(["high", "medium", "low"]);

export const cleanupDecisionSchema = z.object({
  retained: z.array(
    z.object({
      candidateId: z.string().min(1),
      answerSnippet: z.string().min(1).nullable(),
      evidenceExcerpt: z.string().min(1),
      citationUrl: z.string().min(1),
      qualityScore: z.number().min(0).max(1),
      intentMatch: intentMatchSchema.nullable(),
      reason: z.string().min(1)
    })
  ),
  filtered: z.array(
    z.object({
      candidateId: z.string().min(1),
      reasonCode: cleanupReasonCodeSchema,
      reason: z.string().min(1)
    })
  )
});

export type CleanupDecision = z.infer<typeof cleanupDecisionSchema>;
