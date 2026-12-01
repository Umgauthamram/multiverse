import { z } from "zod";
import { formatLine, type ParsedSceneLine } from "@/lib/scene/sceneLanguage";
import { compileBoot, compileFork, compileEnd, compileStatus } from "@/lib/scene/sceneCompiler";

const stats = z.object({ happiness: z.number().finite(), health: z.number().finite(), relationships: z.number().finite(), career: z.number().finite() });
export const historyRecordSchema = z.object({
  sessionId: z.string(), timelineId: z.enum(["S1","S2","S3","S4"]),
  quarter: z.number().int().min(1).max(20), branchOption: z.enum(["A","B"]),
  branchName: z.string(), branchLocation: z.string(), personaSeed: z.string(),
  startingSavings: z.number().finite(), endingSavings: z.number().finite(),
  monthlyIncome: z.number().finite(), monthlyBurn: z.number().finite(),
  stats, isBurnedOut: z.boolean(), diaryEntry: z.string(),
  status: z.enum(["active", "burned_out", "completed"]),
  rolledEvent: z.object({ type: z.string(), title: z.string(), severity: z.enum(["positive","negative","neutral"]) }),
});
export type HistoryRecord = z.infer<typeof historyRecordSchema>;

// Recover only facts retained in a persisted quarter. Provider calls, intermediate
// deltas and missing conversations have no reconstruction here.
export function quarterHistory(record: HistoryRecord) {
  const scope = { kind: "quarter" as const, raw: `@${record.timelineId}/Q${record.quarter}`, storyId: record.timelineId, quarter: record.quarter };
  const line = (verb: ParsedSceneLine["verb"], args: ParsedSceneLine["args"]) => formatLine({ scope, verb, args });
  const s = record.stats;
  return [
    line("ROLL", { ev: record.rolledEvent.type, title: record.rolledEvent.title, sev: ({positive:"pos",negative:"neg",neutral:"neu"})[record.rolledEvent.severity] }),
    line("CALC", { cash0: record.startingSavings, inc: record.monthlyIncome, exp: record.monthlyBurn,
      evc: record.endingSavings-record.startingSavings-3*(record.monthlyIncome-record.monthlyBurn), cash1: record.endingSavings }),
    line("CLAMP", { joy: s.happiness, hp: s.health, rel: s.relationships, car: s.career, hit: "none" }),
    formatLine(compileStatus(record.timelineId, record.quarter, s, record.isBurnedOut)),
    line("SAY", { who: "you", text: record.diaryEntry }),
    line("DONE", {}),
  ];
}
export function historyMetadata(record: HistoryRecord) {
  return [formatLine(compileBoot(record.sessionId, 4, 20)),
    formatLine(compileFork(record.timelineId, record.branchOption, record.personaSeed, record.branchName, record.branchLocation))];
}
export function historyEnd(record: HistoryRecord) {
  return formatLine(compileEnd(record.timelineId, record.endingSavings, record.status));
}
