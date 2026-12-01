import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe,expect,it } from "vitest";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import { worldEvolution } from "@/lib/theater/worldEvolution";
import { compareStored,finaleReady,quarterCheckpoints,recordedOutcomes } from "@/lib/theater/recordedFinale";
import { RecordedResults } from "@/components/theater/RecordedResults";

function recording() {
  const journal = new VillagePlayback();
  journal.append(['@* BOOT sess=finale stories=2 quarters=1',
    '@S1 FORK opt=A seed=bold label="Studio" loc="Delhi"','@S2 FORK opt=B seed=balanced label="Office" loc="London"',
    '@S1/Q1 ROLL ev=promotion sev=pos title="Promotion"','@S1/Q1 CALC cash0=1 inc=0 exp=0 evc=-1 cash1=0',
    '@S1/Q1 CLAMP joy=0 hp=20 rel=30 car=80 hit=joy','@S1/Q1 STATUS st=burnout burn=1','@S1/Q1 SAY who=you text="An earlier diary"','@S1/Q1 DONE',
    '@S2/Q1 ROLL ev=layoff sev=neg title="Layoff"','@S2/Q1 CALC cash0=20 inc=0 exp=0 evc=0 cash1=20',
    '@S2/Q1 CLAMP joy=50 hp=60 rel=70 car=40 hit=none','@S2/Q1 STATUS st=plateau burn=0','@S2/Q1 SAY who=you text="Other diary"','@S2/Q1 DONE',
    '@S1 END cash=0 st=burnout','@S2 END cash=20 st=plateau','@* FINISH']);
  return journal;
}
describe("reversible recorded world evolution", () => {
  it("isolates markers by branch and reconstructs earlier decoration on seek", () => {
    const journal = recording();
    expect(worldEvolution(journal,3)).toEqual([]);
    expect(worldEvolution(journal,4)).toMatchObject([{storyId:"S1",target:"workplace",label:"Promotion recorded",index:4}]);
    const before = JSON.stringify(journal.moments);
    const variants = worldEvolution(journal,18);
    expect(variants.map(item => [item.storyId,item.label])).toEqual([["S1","Promotion recorded"],["S1","Burnout recorded"],["S2","Layoff recorded"]]);
    expect(worldEvolution(journal,4)).toHaveLength(1);
    expect(JSON.stringify(journal.moments)).toBe(before);
  });
  it("clears rest and health markers only at supported subsequent records", () => {
    const journal = recording();
    journal.append(['@S1/Q2 ROLL ev=health_shock sev=neg title="Health setback"','@S1/Q2 STATUS st=plateau burn=0']);
    expect(worldEvolution(journal,20).filter(item => item.target === "home").map(item => item.label)).toEqual(["Health setback recorded"]);
    journal.append(['@S1/Q3 ROLL ev=steady sev=neu title="Routine"']);
    expect(worldEvolution(journal,21).some(item => item.target === "home")).toBe(false);
    expect(worldEvolution(journal,19).some(item => item.label === "Burnout recorded")).toBe(true);
  });
});
describe("recorded finale projections", () => {
  it("requires terminal evidence, all branch endings and fully drained presentation time", () => {
    const journal = recording();
    expect(finaleReady(journal,journal.duration-0.01)).toBe(false);
    expect(finaleReady(journal,journal.duration)).toBe(true);
    const unfinished = new VillagePlayback();
    unfinished.append(['@* BOOT sess=early stories=2 quarters=1','@S1 FORK opt=A seed=bold label="Studio" loc="Delhi"','@S1 END cash=0 st=plateau','@* FINISH']);
    expect(finaleReady(unfinished,unfinished.duration)).toBe(false);
    const noTerminal = new VillagePlayback();
    noTerminal.append(['@S1 FORK opt=A seed=bold label="Studio" loc="Delhi"','@S1 END cash=0 st=plateau']);
    expect(finaleReady(noTerminal,noTerminal.duration)).toBe(false);
  });
  it("uses final END cash and recorded CLAMP stats without replacing zero or missing values", () => {
    const journal = recording();
    const outcomes = recordedOutcomes(journal);
    expect(outcomes[0]).toMatchObject({id:"S1",cash:0,stats:{happiness:0,health:20},status:"burnout",complete:true});
    expect(outcomes[0].source).toContain("END · Event 16");
    expect(recordedOutcomes(journal,3)[0]).toMatchObject({cash:null,stats:null,complete:false});
    expect(quarterCheckpoints(journal,"S1").map(item => item.index)).toEqual([9]);
    expect(quarterCheckpoints(journal,"S2",9)).toEqual([]);
  });
  it("reconciles stored summaries on branch identity, cash, every stat and quarter count", () => {
    const row = recordedOutcomes(recording())[0];
    const saved = {timelineId:"S1",finalSavings:0,finalStats:row.stats!,totalQuartersCompleted:1};
    expect(compareStored(row,saved)).toBe("Matches stored outcome");
    expect(compareStored(row,{...saved,timelineId:"S2"})).toContain("differ");
    expect(compareStored(row,{...saved,finalSavings:1})).toContain("differ");
    expect(compareStored(row,{...saved,totalQuartersCompleted:0})).toContain("differ");
    expect(compareStored(row,{...saved,finalStats:{...saved.finalStats,health:0}})).toContain("differ");
    expect(compareStored(row)).toContain("unavailable");
  });
  it.each(["cards","comparison","tree","report"] as const)("renders the %s view from the same journal without simulation requests",tab => {
    const journal = recording();
    const before = JSON.stringify(journal.moments);
    const html = renderToStaticMarkup(<RecordedResults journal={journal} cursor={18} demo tab={tab} setTab={() => {}} close={() => {}} replay={() => {}} />);
    expect(html).toContain("Return to world");
    expect(html).not.toContain("$0");
    if (tab === "cards") {expect(html).toContain("Studio");expect(html).toContain("END · Event 16");}
    if (tab === "report") expect(html).toContain("no stored narrator report");
    if (tab === "tree") expect(html).toContain('aria-label="S1 quarter 1"');
    expect(JSON.stringify(journal.moments)).toBe(before);
  });
});
