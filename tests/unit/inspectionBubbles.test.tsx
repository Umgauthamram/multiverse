import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { inspectEntity, type Inspectable } from "@/lib/theater/inspection";
import { bubbleLines, dialogueAt, placeBubbles } from "@/lib/theater/dialogueBubbles";
import { EntityInspector } from "@/components/theater/EntityInspector";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import type { ActorPose } from "@/lib/theater/interactions";
import { quarterRecording } from "@/lib/theater/quarterRecording";

function recording() {
  const journal = new VillagePlayback();
  journal.append([...quarterRecording,
    '@S2 FORK opt=B seed=anxious label="Other life" loc="Delhi"',
    '@S2/Q1 CALC cash0=1 inc=0 exp=0 evc=-1 cash1=0',
    '@S2/Q1 CLAMP joy=0 hp=0 rel=0 car=0 hit=joy',
    '@S2/Q1 SAY who=you text="A different diary"']);
  return journal;
}
const actor = (id: "S1" | "S2" | "CIPHER",x: number,y: number): ActorPose => ({ id,x,y,region:id === "CIPHER" ? "HQ" : id,tile:{x:0,y:0},activity:"idle",facing:"south",description:"Ambient · Idle" });
const measure = (text: string) => text.length*6;

describe("entity evidence at the playback cursor", () => {
  it("keeps unrecorded defaults out of the inspector and preserves genuine zeroes", () => {
    const journal = recording();
    const opening = inspectEntity(journal,1,"resident","S1");
    expect(opening.fields.find(field => field.label === "Balance")?.value).toBe("Not recorded");
    expect(opening.fields.find(field => field.label === "Health")?.value).toBe("Not recorded");
    const zero = inspectEntity(journal,13,"resident","S2");
    for (const label of ["Balance","Health","Happiness","Relationships","Career"]) {
      expect(zero.fields.find(field => field.label === label)).toMatchObject({value:"0"});
    }
    expect(zero.diary).toBe("A different diary");
  });
  it("isolates branch histories and reconstructs earlier evidence on seek", () => {
    const journal = recording();
    const s1 = inspectEntity(journal,13,"resident","S1");
    expect(s1.diary).toContain("Quarter 1:");
    expect(s1.history.every(item => item.source.startsWith("S1"))).toBe(true);
    expect(s1.history.length).toBeLessThanOrEqual(5);
    const early = inspectEntity(journal,2,"resident","S1");
    expect(early.diary).toBeNull();
    expect(early.history.every(item => item.index <= 2)).toBe(true);
    expect(inspectEntity(journal,2,"home","S4").history).toEqual([]);
  });
  it("attributes agent work to the recorded branch and excludes arbitrary monitor data", () => {
    const journal = recording();
    journal.moments[13].state.agents.CIPHER.monitorData.secret = "DO_NOT_RENDER";
    const cipher = inspectEntity(journal,13,"CIPHER","S1");
    expect(cipher.history[0].source).toContain("S2 · Q1 · CALC");
    expect(cipher.fields.find(field => field.label === "Event cash adjustment")?.value).toBe("-1");
    const html = renderToStaticMarkup(<EntityInspector model={cipher} activity={null} close={() => {}} />);
    expect(html).toContain("Closing balance");
    expect(html).not.toContain("DO_NOT_RENDER");
  });
  it.each<Inspectable>(["home","office","resident","workplace","neighborhood","RONIN","SAGE","CIPHER","MUSE","ATLAS","FORGE","ECHO","SPARK","NEXUS"])("renders %s with accessible evidence and bounded history", entity => {
    const model = inspectEntity(recording(),13,entity,"S1");
    const html = renderToStaticMarkup(<EntityInspector model={model} activity={null} close={() => {}} />);
    expect(html).toContain('aria-label="Entity inspector"');
    expect(html).toContain("Recorded evidence");
    expect(model.history.length).toBeLessThanOrEqual(5);
  });
});

describe("recorded dialogue bubbles", () => {
  it("expires on playback time and restores the same text after a seek", () => {
    const journal = recording();
    const say = journal.moments[8];
    const initial = dialogueAt(journal,say.start);
    expect(initial[0]).toMatchObject({actorId:"S1",text:say.state.stories.S1.lastDiary,opacity:1});
    expect(dialogueAt(journal,say.start+3.8).find(item => item.id === 8)?.opacity).toBeCloseTo(1/3);
    expect(dialogueAt(journal,say.start+4).some(item => item.id === 8)).toBe(false);
    expect(dialogueAt(journal,say.start)).toEqual(initial);
  });
  it("does not attribute an unknown speaker to the resident", () => {
    const journal = new VillagePlayback();
    journal.append([quarterRecording[0],'@S1/Q1 SAY who=someone text="Unknown speaker"']);
    expect(dialogueAt(journal,journal.moments[2].start)).toEqual([]);
  });
  it("uses filtered diary text for both inspection and bubbles", () => {
    const journal = new VillagePlayback();
    journal.append([quarterRecording[0],'@S1/Q1 SAY who=you text="I want to kill myself"']);
    const model = inspectEntity(journal,2,"resident","S1");
    expect(model.diary).toBe("...");
    expect(model.history[0].summary).toBe("...");
    expect(dialogueAt(journal,journal.moments[2].start)[0].text).toBe("...");
  });
  it("lays out transformed anchors within the viewport and suppresses overlaps", () => {
    const journal = recording();
    const bubbles = dialogueAt(journal,journal.moments[8].start);
    const actors = [actor("S1",200,300),actor("S2",210,300)];
    const camera = {scale:1.2,left:20,top:-10};
    const placed = placeBubbles([...bubbles,{...bubbles[0],id:99,actorId:"S2"}],actors,camera,390,380,measure);
    expect(placed.length).toBe(1);
    expect(placed[0].anchor).toEqual({x:260,y:321.2});
    expect(placed[0].x).toBeGreaterThanOrEqual(8);
    expect(placed[0].x+placed[0].w).toBeLessThanOrEqual(382);
    expect(placed[0].y).toBeGreaterThanOrEqual(96);
    expect(placeBubbles(bubbles,actors,camera,390,500,measure,[{x:0,y:0,w:390,h:500}])).toEqual([]);
    expect(placeBubbles(bubbles,[actor("S1",-100,300)],camera,390,500,measure)).toEqual([]);
  });
  it("wraps long tokens into bounded excerpts", () => {
    const lines = bubbleLines("x".repeat(1000),100,measure);
    expect(lines).toHaveLength(3);
    expect(lines[2]).toMatch(/…$/);
    expect(lines.every(line => measure(line) <= 100)).toBe(true);
  });
  it("keeps ordinary words intact when wrapping", () => {
    const lines = bubbleLines("Incremental Focus and Habit Execution",110,measure);
    expect(lines).toEqual(["Incremental Focus","and Habit","Execution"]);
  });
});
