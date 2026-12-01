import { describe, expect, it } from "vitest";
import { InteractionPlayback, residentTargets } from "@/lib/theater/interactions";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import { worldRoute, stepNavigation, tileKey, type NavigationActor } from "@/lib/theater/worldNavigation";
import { agentWorkstations, regionFor, worldWalkable } from "@/lib/theater/world";
import { TILE } from "@/lib/theater/village";
import { formatLine } from "@/lib/scene/sceneLanguage";

function recording(handoff = false) {
  const log = new VillagePlayback();
  log.append([
    "@* BOOT sess=movement stories=4 quarters=20",
    '@S1 FORK opt=A seed=bold label="Studio" loc="Delhi"',
    '@S2 FORK opt=B seed=balanced label="Office" loc="London"',
    ...(handoff ? ['@S1/Q1 ROLL ev=health_shock sev=neg title="Health setback"'] : []),
    ...Array.from({ length: 160 }, () => "@* PROGRESS done=1 total=80"),
  ]);
  return log;
}

describe("world navigation", () => {
  it("routes to every furniture anchor inside its region, through actual doors", () => {
    for (const region of ["S1", "S2", "S3", "S4"] as const) {
      const origin = regionFor(region);
      const start = { x: origin.x+5, y: origin.y+5 };
      for (const target of residentTargets(region)) {
        const path = worldRoute(start, target.tile, region);
        expect(path.length, target.name).toBeGreaterThan(0);
        expect(path.every(point => worldWalkable(point, region))).toBe(true);
        for (let i = 1; i < path.length; i++) {
          expect(Math.abs(path[i].x-path[i-1].x)+Math.abs(path[i].y-path[i-1].y)).toBe(1);
        }
        if (target.name === "workplace desk") {
          expect(path).toContainEqual({ x: origin.x+6, y: origin.y+7 });
          expect(path).toContainEqual({ x: origin.x+19, y: origin.y+7 });
        }
      }
    }
  });
  it("rejects blocked and cross-scenario destinations with no direct fallback", () => {
    expect(worldRoute({ x: 7, y: 7 }, { x: 5, y: 5 }, "S1")).toEqual([]);
    expect(worldRoute({ x: 7, y: 7 }, { x: 41, y: 7 }, "S1")).toEqual([]);
    expect(worldRoute({ x: 7, y: 7 }, { x: -1, y: 7 }, "S1")).toEqual([]);
  });
  it("reserves doorways and next tiles in stable actor order, independent of array order", () => {
    const actors: NavigationActor[] = [
      { id: "A", region: "S1", tile: { x: 8, y: 8 }, destination: { x: 8, y: 11 } },
      { id: "B", region: "S1", tile: { x: 8, y: 10 }, destination: { x: 8, y: 7 } },
    ];
    const reversed = structuredClone(actors).reverse();
    const old = actors.map(actor => tileKey(actor.tile));
    stepNavigation(actors);
    stepNavigation(reversed);
    expect(new Set(actors.map(actor => tileKey(actor.tile))).size).toBe(2);
    expect(actors[0].tile).toEqual({ x: 8, y: 9 });
    expect(actors[1].tile).toEqual({ x: 8, y: 10 });
    expect(actors.map(actor => tileKey(actor.tile)).filter(key => old.includes(key))).toHaveLength(1);
    expect(reversed.reverse()).toEqual(actors);
    for (let step = 0; step < 40; step++) {
      stepNavigation(actors);
      expect(new Set(actors.map(actor => tileKey(actor.tile))).size).toBe(2);
    }
    expect(actors.every(actor => tileKey(actor.tile) === tileKey(actor.destination))).toBe(true);
  });
});

describe("presentation interaction scheduler", () => {
  it("plays furniture routines without mutating the journal or crossing scenario boundaries", () => {
    const log = recording();
    const before = JSON.stringify(log.moments);
    const runtime = new InteractionPlayback(log);
    const activities = new Set<string>();
    for (let time = 0; time < 100; time += 0.2) {
      const actors = runtime.sample(time);
      expect(new Set(actors.map(actor => tileKey(actor.tile))).size).toBe(actors.length);
      for (const actor of actors) {
        expect(worldWalkable(actor.tile, actor.region)).toBe(true);
        if (actor.id === "S1") activities.add(actor.activity);
        if (actor.activity === "walk") {
          expect(worldWalkable({ x: Math.floor(actor.x/TILE), y: Math.floor(actor.y/TILE) }, actor.region)).toBe(true);
        }
      }
    }
    expect(activities).toEqual(new Set(["walk", "rest", "eat", "idle", "work", "sleep", "sit"]));
    expect(JSON.stringify(log.moments)).toBe(before);
  });
  it("reconstructs mid-walk, furniture alignment and handoff state after backwards and forwards seeks", () => {
    const log = recording(true);
    const runtime = new InteractionPlayback(log);
    runtime.sample(95.1);
    for (const time of [3.3, 18.75, 51.1, 22.4, 85.2, 0]) {
      expect(runtime.sample(time)).toEqual(new InteractionPlayback(log).sample(time));
      expect(runtime.sample(time)).toEqual(runtime.sample(time));
    }
  });
  it("waits for both recorded handoff participants before playing a conversation, then releases desks", () => {
    const runtime = new InteractionPlayback(recording(true));
    let sawMeeting = false;
    let returned = false;
    for (let time = 3; time < 60; time += 0.4) {
      const actors = runtime.sample(time);
      const speakers = actors.filter(actor => actor.activity === "talk");
      if (speakers.length) {
        sawMeeting = true;
        expect(speakers.map(actor => actor.id).sort()).toEqual(["CIPHER", "MUSE"]);
        expect(speakers.every(actor => actor.description.includes("Recorded task handoff"))).toBe(true);
      }
      if (sawMeeting && actors.filter(actor => actor.region === "HQ").every(actor => {
        const workstation = agentWorkstations[actor.id as keyof typeof agentWorkstations];
        return actor.x === workstation.x && actor.y === workstation.y;
      })) returned = true;
    }
    expect(sawMeeting).toBe(true);
    expect(returned).toBe(true);
  });
  it("releases a bed interaction before routing a newly recorded promotion to the workplace", () => {
    const base = recording();
    const sampler = new InteractionPlayback(base);
    let asleepAt = 0;
    for (let time = 5; time < 100; time += 0.1) {
      const resident = sampler.sample(time).find(actor => actor.id === "S1")!;
      if (resident.activity === "sleep" && resident.x < resident.tile.x*TILE) {
        asleepAt = time;
        break;
      }
    }
    expect(asleepAt).toBeGreaterThan(0);
    const lines = base.moments.slice(1).map(moment => formatLine(moment.event!));
    const nextMoment = base.moments.findIndex(moment => moment.start >= asleepAt);
    const insertion = nextMoment-1;
    const interrupted = new VillagePlayback();
    interrupted.append([...lines.slice(0, insertion),
      '@S1/Q1 ROLL ev=promotion sev=pos title="Promotion"',
      ...lines.slice(insertion)]);
    const runtime = new InteractionPlayback(interrupted);
    const time = base.moments[nextMoment].start;
    const before = runtime.sample(time-0.05).find(actor => actor.id === "S1")!;
    const after = runtime.sample(time+0.45).find(actor => actor.id === "S1")!;
    expect(Math.hypot(after.x-before.x, after.y-before.y)).toBeLessThan(4.001);
    const later = runtime.sample(time+12).find(actor => actor.id === "S1")!;
    expect(later.description).toContain("Recorded event · Promotion");
  });
  it("preserves already presented movement when later batches arrive", () => {
    const log = recording();
    const runtime = new InteractionPlayback(log);
    const old = runtime.sample(35.5);
    log.append(["@S1/Q2 CALC cash0=100 inc=0 exp=0 evc=0 cash1=100"]);
    runtime.sample(log.duration);
    expect(runtime.sample(35.5)).toEqual(old);
  });
});
