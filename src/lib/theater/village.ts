// Original 16 px orthogonal map. Walls, doors and furniture share the same
// tile data as navigation so changing an interior also changes its walkmask.
export const TILE = 16;
export const village = [
  "TTTTTTTTTTTTTTTTTTTTTTTTTTTT",
  "T,g,g,,,g,,,,,g,,,,g,,g,,,gT",
  "T,#########,,,,###########,T",
  "T,#B..L..K#,,, #L..D..D.L# T",
  "T,#b......#,,, #.........# T",
  "T,#..rr...#,,, #..rrr....# T",
  "T,#..rr..P#,,, #..rrr...P# T",
  "T,####.####,,, ####.###### T",
  "T,ggg,=,gg,g,,ggg,,=,gggg,,T",
  "T=====+============+=======T",
  "T,gg,,=,,gg,,gg,gg,=,g~~,g,T",
  "T,,,g,===+=========+,g~~~,,T",
  "T,TTT,,g,,,,g,,g,,,g,,TTT,,T",
  "TTTTTTTTTTTTTTTTTTTTTTTTTTTT",
].map(row => row.replaceAll(" ", ","));

export interface TilePoint { x: number; y: number }
export const mapWidth = village[0].length * TILE;
export const mapHeight = village.length * TILE;
export const walkable = (p: TilePoint) => ".,gr=+".includes(village[p.y]?.[p.x] ?? "!");
const key = (p: TilePoint) => p.y * village[0].length + p.x;

export function route(start: TilePoint, end: TilePoint): TilePoint[] {
  if (!walkable(start) || !walkable(end)) return [];
  const queue = [start];
  const parents = new Map<number, TilePoint | null>([[key(start), null]]);
  for (let i = 0; i < queue.length; i++) {
    const point = queue[i];
    if (point.x === end.x && point.y === end.y) {
      const result: TilePoint[] = [];
      for (let p: TilePoint | null = point; p; p = parents.get(key(p)) ?? null) result.push(p);
      return result.reverse();
    }
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const next = { x: point.x + dx, y: point.y + dy };
      if (!walkable(next) || parents.has(key(next))) continue;
      parents.set(key(next), point);
      queue.push(next);
    }
  }
  return [];
}

// An ambient walk between the rug and garden. Both ends are within the
// displayed life. Walking carries no economic or social meaning.
const gardenPath = route({ x: 5, y: 5 }, { x: 9, y: 11 });
export function residentPose(seconds: number) {
  const length = gardenPath.length - 1;
  const tick = (seconds * 2.2) % (2 * length + 8);
  const returning = tick >= length + 4;
  const progress = Math.min(length, Math.max(0, returning ? 2 * length + 4 - tick : tick));
  const index = Math.min(length - 1, Math.floor(progress));
  const from = gardenPath[index], to = gardenPath[index + 1];
  const part = progress - index;
  const sign = returning ? -1 : 1;
  return {
    x: (from.x + 0.5 + (to.x - from.x) * part) * TILE,
    y: (from.y + 0.75 + (to.y - from.y) * part) * TILE,
    dx: (to.x - from.x) * sign, dy: (to.y - from.y) * sign,
    walking: tick < length || (returning && progress > 0),
  };
}

export const places = {
  home: { x: 2, y: 2, w: 9, h: 6, name: "Garden house" },
  office: { x: 15, y: 2, w: 11, h: 6, name: "Agent headquarters" },
};

export function viewport(width: number, height: number, focus: TilePoint | null) {
  const fit = Math.min(width / mapWidth, height / mapHeight);
  const scale = focus ? Math.max(fit, Math.min(width / 185, height / 135)) : fit;
  const left = focus ? Math.max(width - mapWidth * scale, Math.min(0, width / 2 - focus.x * scale)) : 0;
  const top = focus ? Math.max(height - mapHeight * scale, Math.min(0, height / 2 - focus.y * scale)) : 0;
  return {
    scale,
    left: mapWidth * scale < width ? (width - mapWidth * scale) / 2 : left,
    top: mapHeight * scale < height ? (height - mapHeight * scale) / 2 : top,
  };
}
