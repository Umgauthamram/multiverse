import { describe, expect, it } from "vitest";
import { mapHeight, mapWidth, residentPose, route, TILE, village, viewport, walkable } from "@/lib/theater/village";
import { VillagePlayback } from "@/lib/theater/villagePlayback";

describe("garden neighborhood", () => {
  it("uses a rectangular map with a walkable doorway and inaccessible furniture", () => {
    expect(village.every(row => row.length === village[0].length)).toBe(true);
    const start = { x: 5, y: 5 };
    const path = route(start, { x: 9, y: 11 });
    expect(path).toContainEqual({ x: 6, y: 7 });
    expect(path.every(walkable)).toBe(true);
    expect(route(start, { x: 3, y: 3 })).toEqual([]);
    expect(route(start, { x: -1, y: 6 })).toEqual([]);
    for (let t = 0; t < 30; t += 0.1) {
      const pose = residentPose(t);
      expect(walkable({ x: Math.floor(pose.x/TILE), y: Math.floor(pose.y/TILE) })).toBe(true);
    }
  });
  it.each([[390, 650], [1280, 650], [840, 320]])("fits both edges in a %i × %i viewport", (w, h) => {
    const camera = viewport(w, h, null);
    expect(camera.left).toBeGreaterThanOrEqual(0);
    expect(camera.top).toBeGreaterThanOrEqual(0);
    expect(camera.left + mapWidth * camera.scale).toBeLessThanOrEqual(w + 0.001);
    expect(camera.top + mapHeight * camera.scale).toBeLessThanOrEqual(h + 0.001);
  });
  it("preserves a recorded zero balance and the camera subject after seeking back across a second branch", () => {
    const lines = [
      '@S1 FORK opt=A seed=bold label="Studio" loc="Delhi"',
      '@S1/Q1 ROLL ev=repair sev=neg title="Equipment repair"',
      "@S1/Q1 CALC cash0=300 inc=0 exp=100 evc=0 cash1=0",
      "@S1/Q1 DONE",
      '@S2 FORK opt=B seed=balanced label="Office" loc="London"',
    ];
    const a = new VillagePlayback(), b = new VillagePlayback();
    a.append(lines);
    b.append(lines.slice(0, 3));
    const seconds = b.moments[3].start + 0.4;
    const sought = a.moments[a.indexAt(seconds)];
    expect(sought).toEqual(b.moments[b.indexAt(seconds)]);
    expect(sought.storyId).toBe("S1");
    expect(sought.state.stories.S1.currentSavings).toBe(0);
    expect(sought.state.stories.S2).toBeUndefined();
    expect(sought.event?.verb).toBe("CALC");
  });
});
