import { worldWalkable, type RegionId } from "./world";
import type { TilePoint } from "./village";

export const tileKey = (point: TilePoint) => `${point.x},${point.y}`;
export const sameTile = (a: TilePoint, b: TilePoint) => a.x === b.x && a.y === b.y;

export function worldRoute(start: TilePoint, end: TilePoint, region: RegionId, occupied = new Set<string>()): TilePoint[] {
  if (!worldWalkable(start, region) || !worldWalkable(end, region) || occupied.has(tileKey(end))) return [];
  const queue = [start];
  const parents = new Map<string, TilePoint | null>([[tileKey(start), null]]);
  for (let i = 0; i < queue.length; i++) {
    const point = queue[i];
    if (sameTile(point, end)) {
      const result: TilePoint[] = [];
      for (let current: TilePoint | null = point; current; current = parents.get(tileKey(current)) ?? null) result.push(current);
      return result.reverse();
    }
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const next = { x: point.x+dx, y: point.y+dy };
      const key = tileKey(next);
      if (!worldWalkable(next, region) || occupied.has(key) || parents.has(key)) continue;
      parents.set(key, point);
      queue.push(next);
    }
  }
  return [];
}

export interface NavigationActor {
  id: string;
  region: RegionId;
  tile: TilePoint;
  destination: TilePoint;
  waitingSteps?: number;
}

// Reserve both the old and next tile for the entire movement interval. This
// prevents head-on swaps, following too closely and crossing a doorway together.
export function stepNavigation<T extends NavigationActor>(actors: T[]): void {
  const occupied = new Set(actors.map(actor => tileKey(actor.tile)));
  const reserved = new Set<string>();
  for (const actor of [...actors].sort((a, b) => a.id < b.id ? -1 : 1)) {
    if (sameTile(actor.tile, actor.destination)) continue;
    const blocked = new Set([...occupied, ...reserved]);
    blocked.delete(tileKey(actor.tile));
    let path = worldRoute(actor.tile, actor.destination, actor.region, blocked);
    if (path.length < 2) path = worldRoute(actor.tile, actor.destination, actor.region);
    let next: TilePoint | undefined = path[1];
    if (!next || blocked.has(tileKey(next))) {
      actor.waitingSteps = (actor.waitingSteps ?? 0)+1;
      if (actor.waitingSteps < 3 || !next) continue;
      // Step aside in an open area, preserving the destination. Never yield
      // into a wall, another actor, or a second narrow doorway.
      next = [[1,0],[0,1],[-1,0],[0,-1]].map(([dx,dy]) => ({ x: actor.tile.x+dx, y: actor.tile.y+dy }))
        .find(point => worldWalkable(point, actor.region) && !blocked.has(tileKey(point)) &&
          [[1,0],[0,1],[-1,0],[0,-1]].filter(([dx,dy]) => worldWalkable({ x: point.x+dx, y: point.y+dy }, actor.region)).length >= 3);
      if (!next) continue;
    }
    actor.waitingSteps = 0;
    actor.tile = next;
    reserved.add(tileKey(actor.tile));
  }
}
