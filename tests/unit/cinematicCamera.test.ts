import { describe, expect, it } from "vitest";
import { CinematicDirector } from "@/lib/theater/cinematicDirector";
import { CameraController, clampCamera, targetCamera } from "@/lib/theater/cameraController";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import { screenToWorld, worldWidth, worldHeight } from "@/lib/theater/world";
import { quarterRecording } from "@/lib/theater/quarterRecording";

function recording() {
  const journal = new VillagePlayback();
  journal.append(["@* BOOT sess=camera stories=1 quarters=1", ...quarterRecording, "@S1 END cash=32897 st=thriving", "@* FINISH"]);
  return journal;
}

describe("cinematic direction", () => {
  it("establishes overview, HQ and the recorded branch, then frames events and final overview", () => {
    const journal = recording(), director = new CinematicDirector(journal);
    expect(director.update(0,0,true).target).toBe("overview");
    expect(director.update(2.5,2.5,true).target).toBe("office");
    expect(director.update(4.9,4.9,true)).toMatchObject({ target:"neighborhood",storyId:"S1",caption:"S1 · London AI Startup" });
    const diary = journal.moments.find(moment => moment.event?.verb === "SAY")!;
    expect(director.update(diary.start,20,true)).toMatchObject({ target:"resident",caption:diary.state.stories.S1.lastDiary });
    expect(director.update(journal.duration,25,true).target).toBe("overview");
    expect(director.update(2.5,26,true).target).toBe("office");
  });
  it("coalesces accelerated playback in wall time while allowing significant events to interrupt", () => {
    const journal = new VillagePlayback();
    journal.append(["@* BOOT sess=camera stories=1 quarters=1",quarterRecording[0],
      '@S1/Q1 ROLL ev=health_shock sev=neg title="Health setback"',
      quarterRecording[2]]);
    const director = new CinematicDirector(journal);
    const roll = journal.moments[3], calc = journal.moments[4];
    expect(director.update(0,0,true).target).toBe("overview");
    expect(director.update(roll.start,0.1).target).toBe("overview");
    expect(director.update(roll.start+0.1,1).target).toBe("home");
    expect(director.update(calc.start,1.1).target).toBe("home");
    expect(director.update(calc.start+0.1,3.4).target).toBe("CIPHER");
    const rushed = new CinematicDirector(journal);
    rushed.update(0,0,true);
    rushed.update(roll.start,0.1);
    expect(rushed.update(calc.start,0.9).target).toBe("home");
  });
  it("selects the current cursor on resume and never frames a future outcome", () => {
    const journal = recording(), director = new CinematicDirector(journal);
    director.update(journal.duration,100,true);
    const early = director.update(5,101,true);
    expect(early.target).toBe("neighborhood");
    expect(early.start).toBeLessThanOrEqual(5);
    expect(early.caption).not.toContain("Quarter 1");
  });
});

describe("world camera control", () => {
  it("anchors pointer zoom and immediately stops camera interpolation after manual input", () => {
    const controller = new CameraController(800,500);
    controller.camera = { scale:2,left:-600,top:-450 };
    const pointer = { x:300,y:200 };
    const before = screenToWorld(pointer,controller.camera);
    controller.zoom(1.3,pointer);
    const after = screenToWorld(pointer,controller.camera);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    controller.pan(40,20);
    const manual = { ...controller.camera };
    controller.moveTo(targetCamera("office",undefined,[],800,500),0.1,false);
    expect(controller.camera).toEqual(manual);
    controller.mode = "cinematic";
    controller.moveTo(targetCamera("overview",undefined,[],800,500),0.1,false);
    expect(controller.camera).not.toEqual(manual);
  });
  it("preserves the world center on resize while freely exploring", () => {
    const controller = new CameraController(800,500);
    controller.camera = { scale:2,left:-600,top:-450 };
    controller.mode = "free";
    const before = screenToWorld({x:400,y:250},controller.camera);
    controller.resize(390,740);
    const after = screenToWorld({x:195,y:370},controller.camera);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(controller.mode).toBe("free");
  });
  it.each([[1280,640],[390,600],[840,240]])("fits all bounds below the controls at %i × %i", (width,height) => {
    const fit = clampCamera(targetCamera("overview",undefined,[],width,height),width,height);
    expect(fit.top).toBeGreaterThan(0);
    expect(fit.left).toBeGreaterThanOrEqual(0);
    expect(fit.left+worldWidth*fit.scale).toBeLessThanOrEqual(width+0.001);
    expect(fit.top+worldHeight*fit.scale).toBeLessThanOrEqual(height+0.001);
    const controller = new CameraController(width,height);
    const desired = targetCamera("office",undefined,[],width,height);
    controller.moveTo(desired,0.1,true);
    expect(controller.camera).toEqual(clampCamera(desired,width,height));
  });
});
