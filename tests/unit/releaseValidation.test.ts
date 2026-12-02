import { describe,expect,it,vi } from "vitest";
import { metadata,quarters,endings,outcomes,report } from "../fixtures/releaseSession.mjs";
import { OrderedSceneBuffer } from "@/lib/theater/orderedSceneBuffer";
import { compareStored,finaleReady,recordedOutcomes } from "@/lib/theater/recordedFinale";
import { InteractionPlayback } from "@/lib/theater/interactions";
import { RenderMetrics } from "@/lib/theater/renderMetrics";
import { sessionResultsSchema } from "@/lib/theater/sessionResults";
import { worldWalkable } from "@/lib/theater/world";
import { VillagePlayback } from "@/lib/theater/villagePlayback";

describe("controlled release session", () => {
  it("reconciles shuffled, duplicated reconnect history with all four persisted outcomes", () => {
    const buffer = new OrderedSceneBuffer();
    buffer.ingest([...metadata,...quarters[4]]);buffer.historyReady();
    expect(buffer.journal.moments.at(-1)?.state.progress.done).toBe(0);
    expect(buffer.journal.moments.some(moment => moment.event?.scope.quarter === 2)).toBe(false);
    buffer.ingest([...metadata,...quarters.flat().reverse(),...endings]);buffer.historyReady();
    const count = buffer.journal.moments.length;
    buffer.ingest([...metadata,...quarters.flat(),...endings]);
    expect(buffer.journal.moments).toHaveLength(count);
    expect(buffer.issue).toBeNull();
    expect(buffer.computed).toBe(8);
    expect(finaleReady(buffer.journal,buffer.journal.duration)).toBe(true);
    for (const outcome of recordedOutcomes(buffer.journal))
      expect(compareStored(outcome,outcomes.find(row => row.timelineId === outcome.id))).toBe("Matches stored outcome");
    expect(sessionResultsSchema.safeParse({sessionId:"release",status:"completed",outcomes,report}).success).toBe(true);
    const runtime = new InteractionPlayback(buffer.journal);
    for (const time of [buffer.journal.duration,0,17.3,80.4,9.2,buffer.journal.duration]) {
      const poses = runtime.sample(time);
      expect(poses).toEqual(new InteractionPlayback(buffer.journal).sample(time));
      expect(poses.every(pose => worldWalkable(pose.tile,pose.region))).toBe(true);
      expect(new Set(poses.map(pose => `${pose.tile.x}/${pose.tile.y}`)).size).toBe(poses.length);
    }
  });
  it("rejects a premature terminal record with missing presented quarters", () => {
    const journal = new VillagePlayback();
    journal.append(['@* BOOT sess=gap stories=1 quarters=2','@S1 FORK opt=A seed=bold label="Path A" loc="Delhi"','@S1/Q2 DONE','@S1 END cash=0 st=plateau','@* FINISH']);
    expect(finaleReady(journal,journal.duration)).toBe(false);
  });
});
describe("bounded rendering measurements", () => {
  it("reuses forward checkpoints after a rewind without replaying the entire movement history", () => {
    const buffer = new OrderedSceneBuffer();buffer.ingest([...metadata,...quarters.flat(),...endings]);buffer.historyReady();
    const runtime = new InteractionPlayback(buffer.journal);
    const final = runtime.sample(buffer.journal.duration);
    runtime.sample(0);
    const clones = vi.spyOn(globalThis,"structuredClone");
    try {
      expect(runtime.sample(buffer.journal.duration)).toEqual(final);
      expect(clones.mock.calls.length).toBeLessThan(30);
    } finally {clones.mockRestore();}
  });
  it("bounds repeated-seek samples and excludes hidden-tab intervals", () => {
    const metrics = new RenderMetrics();
    for (let i=0;i<1000;i++) metrics.add(i < 400 ? 100 : 2,16.7);
    metrics.add(900,5000);
    expect(metrics.snapshot()).toEqual({samples:600,cpuP50:2,cpuP95:2,cpuP99:2,frameP95:16.7});
  });
});
