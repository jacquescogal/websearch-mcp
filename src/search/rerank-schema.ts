import { z } from "zod";

export const rejectedReasonCodeSchema = z.enum([
  "duplicate",
  "irrelevant",
  "unsafe",
  "low_information",
  "search_artifact"
]);

export const rankingDecisionSchema = z.object({
  selected: z.array(
    z.object({
      candidateId: z.string().min(1),
      rank: z.number().int().min(1),
      score: z.number().min(0).max(1),
      reason: z.string().min(1),
      evidence: z.array(z.string().min(1))
    })
  ),
  rejected: z.array(
    z.object({
      candidateId: z.string().min(1),
      reasonCode: rejectedReasonCodeSchema,
      reason: z.string().min(1)
    })
  )
});

export type RankingDecision = z.infer<typeof rankingDecisionSchema>;
