import { z } from "zod";

export const urlCleanupRemovedReasonCodeSchema = z.enum([
  "navigation",
  "boilerplate",
  "duplicate",
  "ads",
  "scripts",
  "cookie_banner",
  "irrelevant",
  "restricted",
  "empty"
]);

export const urlCleanupOutputSchema = z.object({
  cleanedText: z.string(),
  title: z.string().min(1).nullable().optional(),
  status: z.literal("cleaned"),
  filterSummary: z.object({
    removed: z.array(
      z.object({
        reasonCode: urlCleanupRemovedReasonCodeSchema,
        description: z.string().min(1)
      })
    )
  }),
  warnings: z.array(z.string().min(1)).nullable().optional()
});

export type UrlCleanupOutput = z.infer<typeof urlCleanupOutputSchema>;
