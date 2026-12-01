import { describe, expect, it } from "vitest";
import { OrderedSceneBuffer } from "@/lib/theater/orderedSceneBuffer";
import { InteractionPlayback } from "@/lib/theater/interactions";
import { quarterRecording } from "@/lib/theater/quarterRecording";
import { parseLine, formatLine } from "@/lib/scene/sceneLanguage";
import type { SceneOperation } from "@/lib/scene/sceneOperation";

function fixture() {
  const setup = ['@* BOOT sess=ordered stories=2 quarters=2',
    ...["S1","S2"].map(id => quarterRecording[0].replace("@S1", "@"+id))];
  const quarters = [1,2].flatMap(q => ["S1","S2"].flatMap(id =>
    quarterRecording.slice(1).map(line => line.replace("@S1/Q1", `@${id}/Q${q}`))));
  return [...setup, ...quarters, '@S1 END cash=32897 st=thriving', '@S2 END cash=32897 st=thriving', '@* FINISH'];
}
function operations(lines: string[]): SceneOperation[] {
  const counts = new Map<string, number>();
  return lines.map(line => {
    const parsed = parseLine(line)!;
    const key = parsed.scope.raw;
    const idx = counts.get(key) ?? 0;
    counts.set(key,idx+1);
    return { id: `${key}/${idx}`, line, idx, storyId: parsed.scope.storyId ?? "*",
      quarter: parsed.scope.quarter ?? 0, ...(parsed.scope.kind === "quarter" ? { quarterSize: 8 } : {}) };
  });
}

describe("ordered scene buffering", () => {
  it("produces identical history and movement from interleaved workers, duplicates and early FINISH", () => {
    const input = operations(fixture());
    const ordered = new OrderedSceneBuffer(), shuffled = new OrderedSceneBuffer();
    ordered.ingest(input); ordered.historyReady();
    shuffled.ingest([...input].reverse());
    shuffled.ingest(input.slice(8,20));
    expect(shuffled.journal.moments).toHaveLength(1);
    shuffled.historyReady();
    expect(shuffled.journal.moments).toEqual(ordered.journal.moments);
    expect(shuffled.journal.moments.at(-1)?.state.isFinished).toBe(true);
    expect(new InteractionPlayback(shuffled.journal).sample(25.2))
      .toEqual(new InteractionPlayback(ordered.journal).sample(25.2));
  });
  it("keeps fast-branch results computed ahead of the playable frontier without reordering watched history", () => {
    const lines = fixture();
    const buffer = new OrderedSceneBuffer();
    buffer.ingestLines(lines.filter(line => !line.startsWith("@S2/Q")));
    buffer.historyReady();
    expect(buffer.frontier).toEqual({ S1: 2, S2: 0 });
    expect(buffer.computed).toBe(2);
    expect(buffer.waitingFor).toBe("S2 Q1");
    expect(buffer.journal.moments.some(m => m.event?.scope.quarter === 2)).toBe(false);
    const watched = structuredClone(buffer.journal.moments);
    buffer.ingestLines(lines);
    expect(buffer.journal.moments.slice(0, watched.length)).toEqual(watched);
    expect(buffer.journal.moments.at(-1)?.state.isFinished).toBe(true);
    const scopes = buffer.journal.moments.filter(m => m.event?.verb === "ROLL").map(m => m.event?.scope.raw);
    expect(scopes).toEqual(["@S1/Q1","@S2/Q1","@S1/Q2","@S2/Q2"]);
  });
  it("waits for missing operation indices even after DONE, then releases once", () => {
    const input = operations(fixture());
    const missing = input.find(op => op.line.includes("@S1/Q1 DELTA"))!;
    const buffer = new OrderedSceneBuffer();
    buffer.ingest(input.filter(op => op !== missing)); buffer.historyReady();
    expect(buffer.waitingFor).toBe("S1 Q1");
    expect(buffer.journal.moments.at(-1)?.state.isFinished).toBe(false);
    buffer.ingest([missing, missing]);
    expect(buffer.journal.moments.filter(m => m.event?.scope.raw === "@S1/Q1" && m.event.verb === "DONE")).toHaveLength(1);
    expect(buffer.journal.moments.at(-1)?.state.isFinished).toBe(true);
  });
  it("ignores a FINISH word inside speech and stops on conflicting immutable operation identities", () => {
    const buffer = new OrderedSceneBuffer();
    buffer.ingestLines(fixture().slice(0,3));
    buffer.historyReady();
    const input = operations(['@S1/Q1 SAY who=you text="FINISH the project"']);
    buffer.ingest(input);
    expect(buffer.computationComplete).toBe(false);
    buffer.ingest([{ ...input[0], line: '@S1/Q1 SAY who=you text="different"' }]);
    expect(buffer.issue).toContain("Conflicting");
  });
  it("can replay expired scene history from persisted quarter facts while preserving a real zero balance", () => {
    const buffer = new OrderedSceneBuffer();
    buffer.record({
      sessionId: "recovered", timelineId:"S1", quarter:1, branchOption:"A", branchName:"Studio", branchLocation:"Delhi", personaSeed:"bold",
      startingSavings:300, endingSavings:0, monthlyIncome:0, monthlyBurn:100,
      stats:{happiness:30,health:40,relationships:50,career:60}, isBurnedOut:false, diaryEntry:"Equipment repaired.",
      rolledEvent:{type:"steady",title:"Equipment repair",severity:"negative"}, status:"active",
    }, "recovered");
    buffer.ingestLines(["@* BOOT sess=recovered stories=1 quarters=1"]);
    buffer.restoreHistory("completed");
    expect(buffer.checkpointReplay).toBe(true);
    expect(buffer.computed).toBe(1);
    expect(buffer.journal.moments.at(-1)?.state.stories.S1.currentSavings).toBe(0);
    expect(buffer.journal.moments.at(-1)?.state.isFinished).toBe(true);
    const verbs = buffer.journal.moments.map(m => m.event?.verb);
    expect(verbs).not.toContain("THINK");
    expect(verbs).not.toContain("DELTA");
    expect(buffer.journal.moments.filter(m => m.event?.verb === "SAY").map(m => formatLine(m.event!))).toHaveLength(1);
  });
});
