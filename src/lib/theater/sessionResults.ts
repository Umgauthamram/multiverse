import { z } from "zod";

export const storedOutcomeSchema = z.object({
  timelineId:z.string(),totalQuartersCompleted:z.number().int(),finalSavings:z.number().finite(),
  finalStats:z.object({happiness:z.number().finite(),health:z.number().finite(),relationships:z.number().finite(),career:z.number().finite()}),
});
export type StoredOutcome = z.infer<typeof storedOutcomeSchema>;
export const reportViewSchema = z.object({
  executiveReflection:z.string(),pathAOverallSummary:z.string(),pathBOverallSummary:z.string(),
  rankedFutures:z.array(z.object({timelineId:z.string(),headline:z.string(),tradeoffSummary:z.string(),score:z.number()})),
  pivotalDivergences:z.array(z.object({title:z.string(),month:z.number(),description:z.string(),counterfactualComparison:z.string()})),
  regretHotspots:z.array(z.object({category:z.string(),insight:z.string(),mitigationAdvice:z.string()})),
});
export const sessionResultsSchema = z.object({sessionId:z.string(),status:z.string(),outcomes:z.array(storedOutcomeSchema),report:reportViewSchema.nullable()});
export type SessionResults = z.infer<typeof sessionResultsSchema>;
