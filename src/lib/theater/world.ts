import { places, residentPose, TILE, village, type TilePoint } from "./village";
import type { AgentId } from "./sceneState";

export type RegionId = "HQ" | "S1" | "S2" | "S3" | "S4";
export interface TileBounds extends TilePoint { w: number; h: number }
export interface WorldRegion extends TileBounds {
  id: RegionId;
  name: string;
}
export interface WorldBuilding extends TileBounds {
  id: string;
  region: RegionId;
  kind: "home" | "workplace" | "office";
  name: string;
  door: TilePoint;
  interaction: TilePoint;
}

export const regions: readonly WorldRegion[] = [
  { id: "S1", name: "Garden quarter", x: 2, y: 2, w: 28, h: 14 },
  { id: "S2", name: "Orchard quarter", x: 36, y: 2, w: 28, h: 14 },
  { id: "HQ", name: "Agent headquarters", x: 24, y: 18, w: 18, h: 8 },
  { id: "S3", name: "Waterside quarter", x: 2, y: 28, w: 28, h: 14 },
  { id: "S4", name: "Woodland quarter", x: 36, y: 28, w: 28, h: 14 },
];
const columns = 66;
const rows = 44;
export const worldWidth = columns * TILE;
export const worldHeight = rows * TILE;
const contains = (bounds: TileBounds, p: TilePoint) =>
  p.x >= bounds.x && p.y >= bounds.y && p.x < bounds.x + bounds.w && p.y < bounds.y + bounds.h;

const hq = [
  "##################",
  "#L.D.D.D..D.D.D.L#",
  "#................#",
  "#L.D.D....D.....P#",
  "#.....rrrrrr.....#",
  "#P....rrrrrr....P#",
  "#................#",
  "#########.########",
];

function createWorld() {
  const tiles: string[][] = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: columns }, (_, x) => x === 0 || y === 0 || x === columns-1 || y === rows-1 ? "T" : ","));
  for (const region of regions) {
    const layout = region.id === "HQ" ? hq : village;
    layout.forEach((row, y) => [...row].forEach((tile, x) => {
      tiles[region.y + y][region.x + x] = tile;
    }));
    if (region.id === "HQ") continue;
    tiles[region.y+5][region.x+3] = "F";
    tiles[region.y+4][region.x+8] = "O";
    tiles[region.y+5][region.x+22] = "C";
    // Each street opens onto the central plaza. Residents remain inside their
    // story's navigation bounds even though the landscaping is connected.
    for (let y = 0; y < region.h; y++) tiles[region.y+y][region.x+13] = "=";
    const gateX = region.x + 13;
    const from = region.y < 18 ? region.y + region.h : 25;
    const to = region.y < 18 ? 25 : region.y;
    for (let y = from; y <= to; y++) tiles[y][gateX] = "=";
    // Authored garden variants share the established furniture scale.
    if (region.id === "S2") {
      for (const x of [3, 8, 23]) tiles[region.y+12][region.x+x] = "T";
    }
    if (region.id === "S3") {
      for (let x = 18; x < 25; x++) tiles[region.y+12][region.x+x] = "~";
    }
    if (region.id === "S4") {
      for (const x of [2, 4, 20, 24]) tiles[region.y+1][region.x+x] = "T";
    }
  }
  for (let x = 14; x <= 50; x++) tiles[26][x] = "=";
  for (const x of [15, 33, 49]) tiles[25][x] = "=";
  return tiles.map(row => row.join(""));
}

export const worldTiles = createWorld();
// The authored tile symbols compile into explicit map layers. Collision reads
// the same walls and props the painter displays.
export const worldLayers = {
  ground: worldTiles.map(row => [...row].map(tile => "#BbLDKPFOC".includes(tile) ? "." : tile === "T" ? "," : tile).join("")),
  structures: worldTiles.map(row => [...row].map(tile => tile === "#" ? tile : " ").join("")),
  objects: worldTiles.map(row => [...row].map(tile => "TBbLDKPFOC".includes(tile) ? tile : " ").join("")),
};

export const buildings: readonly WorldBuilding[] = regions.flatMap<WorldBuilding>(region => {
  if (region.id === "HQ") return [{
    ...region, id: "HQ:office", region: region.id, kind: "office" as const,
    door: { x: 33, y: 25 }, interaction: { x: 33, y: 24 },
  }];
  return (["home", "workplace"] as const).map(kind => {
    const place = places[kind === "home" ? "home" : "office"];
    const doorX = kind === "home" ? 6 : 19;
    return {
      ...place, id: region.id + ":" + kind, region: region.id, kind,
      name: kind === "home" ? "Garden house" : "Workplace",
      x: region.x + place.x, y: region.y + place.y,
      door: { x: region.x + doorX, y: region.y + 7 },
      interaction: { x: region.x + doorX, y: region.y + 6 },
    };
  });
});

export function regionFor(id: string | undefined) {
  return regions.find(region => region.id === id) ?? regions[0];
}

export function buildingFor(kind: WorldBuilding["kind"], storyId?: string) {
  return buildings.find(building => building.kind === kind && building.region === (kind === "office" ? "HQ" : regionFor(storyId).id))!;
}

export function residentInWorld(seconds: number, storyId: string) {
  const local = residentPose(seconds);
  const region = regionFor(storyId);
  return { ...local, x: local.x + region.x*TILE, y: local.y + region.y*TILE };
}

export const cipherPosition = { x: 29.5*TILE, y: 20.75*TILE };
export const agentWorkstations: Record<AgentId, TilePoint> = {
  RONIN: { x: 27.5*TILE, y: 20.75*TILE },
  CIPHER: cipherPosition,
  SAGE: { x: 31.5*TILE, y: 20.75*TILE },
  MUSE: { x: 34.5*TILE, y: 20.75*TILE },
  ATLAS: { x: 36.5*TILE, y: 20.75*TILE },
  FORGE: { x: 38.5*TILE, y: 20.75*TILE },
  ECHO: { x: 27.5*TILE, y: 22.75*TILE },
  SPARK: { x: 29.5*TILE, y: 22.75*TILE },
  NEXUS: { x: 34.5*TILE, y: 22.75*TILE },
};

export function worldWalkable(point: TilePoint, regionId?: RegionId) {
  if (!Number.isInteger(point.x) || !Number.isInteger(point.y)) return false;
  if (regionId && !contains(regionFor(regionId), point)) return false;
  return worldLayers.structures[point.y]?.[point.x] === " "
    && worldLayers.objects[point.y]?.[point.x] === " "
    && ".,gr=+".includes(worldLayers.ground[point.y]?.[point.x] ?? "!");
}

export interface WorldCamera { left: number; top: number; scale: number }
export function worldCamera(width: number, height: number, bounds?: TileBounds): WorldCamera {
  // Keep a full tile of clearance around focused buildings and regions.
  const area = bounds ?? { x: 0, y: 0, w: columns, h: rows };
  const padding = bounds ? TILE : 0;
  const scale = Math.max(0.001, Math.min(width / (area.w*TILE + padding*2), height / (area.h*TILE + padding*2)));
  const centerX = (area.x + area.w/2)*TILE;
  const centerY = (area.y + area.h/2)*TILE;
  const left = width/2 - centerX*scale;
  const top = height/2 - centerY*scale;
  return {
    scale,
    left: worldWidth*scale <= width ? (width-worldWidth*scale)/2 : Math.max(width-worldWidth*scale, Math.min(0, left)),
    top: worldHeight*scale <= height ? (height-worldHeight*scale)/2 : Math.max(height-worldHeight*scale, Math.min(0, top)),
  };
}

export function screenToWorld(point: TilePoint, camera: WorldCamera): TilePoint {
  return { x: (point.x-camera.left)/camera.scale, y: (point.y-camera.top)/camera.scale };
}

export function pickBuilding(point: TilePoint) {
  return buildings.find(building => contains(building, { x: point.x/TILE, y: point.y/TILE }));
}
