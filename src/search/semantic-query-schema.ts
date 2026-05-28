import { z } from "zod";

const generatedQuerySchema = z.object({
  query: z.string().trim().min(1),
  rationale: z.string().trim().min(1)
});

export const semanticQueryDecisionSchema = z
  .object({
    selectedQuery: generatedQuerySchema,
    rejectedQueries: z.array(generatedQuerySchema).max(2)
  })
  .refine((decision) => 1 + decision.rejectedQueries.length <= 3, {
    message: "semantic query generation must return at most 3 total candidates"
  });

export type SemanticQueryDecision = z.infer<typeof semanticQueryDecisionSchema>;
