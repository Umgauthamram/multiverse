"use client";

import { useEffect, useRef, type RefObject } from "react";
import { paintVillage, villagePalettes } from "@/lib/theater/villageArt";
import { appearanceFor, createCharacterAtlas, drawAtlasCharacter, facingFor, type CharacterActivity, type Facing } from "@/lib/theater/characterAtlas";
import { INITIAL_AGENTS, type AgentId, type SceneState } from "@/lib/theater/sceneState";
import { TILE, type TilePoint } from "@/lib/theater/village";
import {
  agentWorkstations, buildingFor, cipherPosition, pickBuilding, regionFor, regions, residentInWorld,
  screenToWorld, worldCamera, worldTiles,
} from "@/lib/theater/world";

export type Entity = "resident" | "cipher" | "home" | "office" | "workplace" | "neighborhood" | AgentId;
type CameraTarget = Entity | "overview";
interface Props {
  seconds: RefObject<number>;
  storyId?: string;
  storyIds: string[];
  agents: SceneState["agents"];
  target: CameraTarget;
  selected: Entity | null;
  select: (entity: Entity, storyId?: string) => void;
  reducedMotion: boolean;
}

function geometry(time: number, target: CameraTarget, width: number, height: number, storyId?: string) {
  const resident = residentInWorld(time, storyId ?? "S1");
  let focus = null;
  if (target === "cipher") focus = { x: cipherPosition.x/TILE-4, y: cipherPosition.y/TILE-3, w: 8, h: 6 };
  if (target in agentWorkstations) {
    const position = agentWorkstations[target as AgentId];
    focus = { x: position.x/TILE-4, y: position.y/TILE-3, w: 8, h: 6 };
  }
  if (target === "resident") focus = { x: resident.x/TILE-5, y: resident.y/TILE-4, w: 10, h: 8 };
  if (target === "home" || target === "office" || target === "workplace") focus = buildingFor(target, storyId);
  if (target === "neighborhood") focus = regionFor(storyId);
  const camera = worldCamera(width, height, focus ?? undefined);
  return { resident, camera };
}

export function VillageStage(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; }, [props]);
  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext("2d", { alpha: false });
    if (!surface || !ctx) return;
    const background = document.createElement("canvas");
    const layer = background.getContext("2d");
    if (!layer) return;
    paintVillage(layer, worldTiles, (x, y) => {
      const region = regions.find(r => x >= r.x && x < r.x+r.w && y >= r.y && y < r.y+r.h);
      return villagePalettes[region?.id ?? "HQ"];
    });
    const agentIds = Object.keys(INITIAL_AGENTS) as AgentId[];
    const atlases = new Map([...["S1", "S2", "S3", "S4"], ...agentIds].map(id => [id, createCharacterAtlas(appearanceFor(id))]));
    let id = 0;
    let width = surface.clientWidth, height = surface.clientHeight;
    let drawn = geometry(0, "overview", width, height);
    let paintedActors: { id: string; x: number; y: number }[] = [];
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    resize.observe(surface);
    const draw = () => {
      const { seconds, storyId, storyIds, agents, target, selected, reducedMotion } = latest.current;
      const time = reducedMotion ? 0 : seconds.current;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(width*dpr), h = Math.round(height*dpr);
      if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
      drawn = geometry(time, target, width, height, storyId);
      const { camera } = drawn;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#233e36";
      ctx.fillRect(0, 0, width, height);
      ctx.translate(camera.left, camera.top);
      ctx.scale(camera.scale, camera.scale);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(background, 0, 0);
      ctx.font = "bold 8px system-ui";
      ctx.textAlign = "center";
      for (const region of regions) {
        const x = (region.x+region.w/2)*TILE;
        const y = (region.y+region.h-0.5)*TILE;
        ctx.fillStyle = "#233e36";
        ctx.fillRect(x-16, y-8, 32, 11);
        ctx.fillStyle = "#fff1cc";
        ctx.fillText(region.id, x, y);
      }
      if (selected === "home" || selected === "office" || selected === "workplace" || selected === "neighborhood") {
        const p = selected === "neighborhood" ? regionFor(storyId) : buildingFor(selected, storyId);
        ctx.strokeStyle = "#fff1ad"; ctx.lineWidth = 1;
        ctx.strokeRect(p.x*TILE+0.5, p.y*TILE+0.5, p.w*TILE-1, p.h*TILE-1);
      }
      const actors: { id: string; x: number; y: number; activity: CharacterActivity; facing: Facing; selected: boolean }[] = storyIds.map(id => {
        const pose = residentInWorld(time, id);
        return { id, ...pose, activity: pose.walking ? "walk" : "idle",
          facing: facingFor(pose.dx, pose.dy), selected: selected === "resident" && id === storyId };
      });
      for (const agentId of agentIds) {
        actors.push({ id: agentId, ...agentWorkstations[agentId], activity: agents[agentId].dotColor === "accent" ? "work" : "sit",
          facing: "north", selected: selected === agentId || (agentId === "CIPHER" && selected === "cipher") });
      }
      actors.sort((a, b) => a.y-b.y);
      paintedActors = actors;
      for (const actor of actors) {
        const atlas = atlases.get(actor.id);
        if (atlas) drawAtlasCharacter(ctx, atlas, actor.x, actor.y, actor.activity, actor.facing, time, actor.selected, reducedMotion);
      }
      id = requestAnimationFrame(draw);
    };
    draw();
    const pick = (e: MouseEvent) => {
      const rect = surface.getBoundingClientRect();
      const point = screenToWorld({ x: e.clientX-rect.left, y: e.clientY-rect.top }, drawn.camera);

      const hit = (p: TilePoint) => Math.abs(p.x-point.x) <= 10 && point.y >= p.y-22 && point.y <= p.y+2;
      for (const actor of [...paintedActors].reverse()) {
        if (!hit(actor)) continue;
        if (actor.id in agentWorkstations) return latest.current.select(actor.id as AgentId);
        return latest.current.select("resident", actor.id);
      }
      const building = pickBuilding(point);
      if (building) return latest.current.select(building.kind, building.region === "HQ" ? undefined : building.region);
    };
    surface.addEventListener("click", pick);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
      surface.removeEventListener("click", pick);
    };
  }, []);
  return <div className="village-stage" data-testid="theater-canvas-container">
    <canvas ref={canvas} role="img" aria-label="Four life neighborhoods around agent headquarters. Use Inspect to select a building or character." />
  </div>;
}
