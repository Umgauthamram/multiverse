import { describe, expect, it } from "vitest";
import { mapHeight, mapWidth, residentPose, route, TILE, village, viewport, walkable } from "@/lib/theater/village";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import { buildings, regions, worldTiles, worldLayers, worldWalkable, worldCamera,
  screenToWorld, pickBuilding, worldWidth, worldHeight, residentInWorld } from "@/lib/theater/world";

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

describe("connected orthogonal world", () => {
  it("keeps every authored doorway and interaction anchor connected to the plaza", () => {
    expect(worldTiles.every(row => row.length === worldTiles[0].length)).toBe(true);
    for (const layer of Object.values(worldLayers)) {
      expect(layer.length).toBe(worldTiles.length);
      expect(layer.every(row => row.length === worldTiles[0].length)).toBe(true);
    }
    const queue = [{ x: 33, y: 26 }];
    const reached = new Set(["33,26"]);
    for (let i = 0; i < queue.length; i++) {
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const p = { x: queue[i].x+dx, y: queue[i].y+dy };
        const key = `${p.x},${p.y}`;
        if (reached.has(key) || !worldWalkable(p)) continue;
        reached.add(key); queue.push(p);
      }
    }
    for (const building of buildings) {
      for (const p of [building.door, building.interaction]) {
        expect(worldWalkable(p, building.region), building.id).toBe(true);
        expect(reached.has(`${p.x},${p.y}`), building.id).toBe(true);
      }
      expect(worldWalkable({ x: building.x, y: building.y })).toBe(false);
    }
  });
  it("keeps resident routes within each life region and excludes other stories", () => {
    for (const id of ["S1", "S2", "S3", "S4"] as const) {
      for (let t = 0; t < 32; t += 0.25) {
        const pose = residentInWorld(t, id);
        const tile = { x: Math.floor(pose.x/TILE), y: Math.floor(pose.y/TILE) };
        expect(worldWalkable(tile, id)).toBe(true);
        expect(worldWalkable(tile, "HQ")).toBe(false);
      }
    }
  });
  it.each([[390,600], [1280,640], [840,240]])("fits the world and buildings at %i × %i with invertible picking", (width, height) => {
    const overview = worldCamera(width, height);
    expect(overview.left).toBeGreaterThanOrEqual(0);
    expect(overview.top).toBeGreaterThanOrEqual(0);
    expect(overview.left+worldWidth*overview.scale).toBeLessThanOrEqual(width+0.001);
    expect(overview.top+worldHeight*overview.scale).toBeLessThanOrEqual(height+0.001);
    for (const building of buildings) {
      const point = { x: (building.x+building.w/2)*TILE, y: (building.y+building.h/2)*TILE };
      for (const camera of [overview, worldCamera(width, height, building)]) {
        const screen = { x: point.x*camera.scale+camera.left, y: point.y*camera.scale+camera.top };
        expect(pickBuilding(screenToWorld(screen, camera))?.id).toBe(building.id);
        expect(building.x*TILE*camera.scale+camera.left).toBeGreaterThanOrEqual(-0.001);
        expect((building.y+building.h)*TILE*camera.scale+camera.top).toBeLessThanOrEqual(height+0.001);
      }
    }
    expect(regions).toHaveLength(5);
  });
});
