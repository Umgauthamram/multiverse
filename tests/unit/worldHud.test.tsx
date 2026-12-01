import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe,expect,it } from "vitest";
import { buildings,regions,services,worldWidth,worldHeight,worldWalkable } from "@/lib/theater/world";
import { worldRoute } from "@/lib/theater/worldNavigation";
import { minimapPoint,minimapViewport,playbackDate,significantMoments } from "@/lib/theater/worldHud";
import { CameraController } from "@/lib/theater/cameraController";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import { WorldMinimap } from "@/components/theater/WorldMinimap";

describe("expanded world facilities", () => {
  it.each(["S1","S2","S3","S4"] as const)("connects every facility in %s to its street without overlapping buildings",id => {
    const region = regions.find(region => region.id === id)!;
    for (const service of services) {
      const building = buildings.find(building => building.region === id && building.kind === service.kind)!;
      const path = worldRoute({x:region.x+13,y:region.y+20},building.interaction,id);
      expect(path.length,building.id).toBeGreaterThan(0);
      expect(path).toContainEqual(building.door);
      expect(path.every(point => worldWalkable(point,id))).toBe(true);
      expect(worldWalkable({x:building.x+1,y:building.y+1},id)).toBe(false);
      expect(buildings.filter(other => other.id !== building.id).some(other =>
        building.x < other.x+other.w && building.x+building.w > other.x && building.y < other.y+other.h && building.y+building.h > other.y)).toBe(false);
    }
  });
  it("keeps every region disjoint", () => {
    for (const a of regions) for (const b of regions.filter(region => region.id !== a.id))
      expect(a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y).toBe(false);
  });
});
describe("minimap navigation and HUD", () => {
  it("maps a pointer to the same world point at different rendered map sizes", () => {
    expect(minimapPoint(80,75,160,150)).toEqual({x:worldWidth/2,y:worldHeight/2});
    expect(minimapPoint(160,150,320,300)).toEqual(minimapPoint(80,75,160,150));
    expect(minimapPoint(-100,1000,160,150)).toEqual({x:0,y:worldHeight});
  });
  it("clips the visible rectangle at the world boundary, including letterboxing", () => {
    expect(minimapViewport({left:100,top:50,scale:0.5},1000,1000)).toEqual({x:0,y:0,w:worldWidth,h:worldHeight});
    expect(minimapViewport({left:-200,top:-100,scale:2},400,200)).toEqual({x:100,y:50,w:200,h:100});
  });
  it("takes camera ownership and centers a selected map point", () => {
    const controller = new CameraController(600,400);
    controller.locate({x:worldWidth/2,y:worldHeight/2});
    expect(controller.mode).toBe("free");
    expect((300-controller.camera.left)/controller.camera.scale).toBeCloseTo(worldWidth/2);
    expect((200-controller.camera.top)/controller.camera.scale).toBeCloseTo(worldHeight/2);
    const manual = {...controller.camera};
    controller.moveTo({left:0,top:0,scale:1},0.1,false);
    expect(controller.camera).toEqual(manual);
  });
  it("offers keyboard-accessible links for all five regions", () => {
    const html = renderToStaticMarkup(<WorldMinimap camera={{left:0,top:0,scale:1}} width={600} height={400} locate={() => {}} focus={() => {}} close={() => {}} />);
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-label="Close map"');
    for (const region of regions) expect(html).toContain(`Focus ${region.name}`);
  });
  it("reports calendar quarters with backend month boundaries", () => {
    expect(playbackDate(0)).toBe("Opening · Month 0");
    expect(playbackDate(4)).toBe("Year 1 · Q4 · Month 12");
    expect(playbackDate(5)).toBe("Year 2 · Q1 · Month 15");
    expect(playbackDate(20)).toBe("Year 5 · Q4 · Month 60");
  });
  it("indexes significant recorded events and retains stable seek positions as history grows", () => {
    const journal = new VillagePlayback();
    journal.append(['@S1 FORK opt=A seed=bold label="Studio" loc="Delhi"','@S1/Q1 ROLL ev=steady sev=neu title="Routine"','@S1/Q2 ROLL ev=promotion sev=pos title="Promotion"']);
    const before = significantMoments(journal);
    expect(before.map(item => item.index)).toEqual([1,3]);
    journal.append(['@S1 END cash=0 st=plateau','@* FINISH']);
    expect(significantMoments(journal).slice(0,2)).toEqual(before);
  });
});
