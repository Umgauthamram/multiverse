"use client";

import { useEffect, useRef, type RefObject } from "react";
import { paintVillage, villagePalettes } from "@/lib/theater/villageArt";
import { appearanceFor, createCharacterAtlas, drawAtlasCharacter } from "@/lib/theater/characterAtlas";
import { INITIAL_AGENTS, type AgentId } from "@/lib/theater/sceneState";
import { InteractionPlayback, type ActorPose } from "@/lib/theater/interactions";
import type { VillagePlayback } from "@/lib/theater/villagePlayback";
import { TILE, type TilePoint } from "@/lib/theater/village";
import {
  agentWorkstations, buildingFor, cipherPosition, pickBuilding, regionFor, regions,
  screenToWorld, worldCamera, worldTiles,
} from "@/lib/theater/world";

export type Entity = "resident" | "cipher" | "home" | "office" | "workplace" | "neighborhood" | AgentId;
type CameraTarget = Entity | "overview";
interface Props {
  seconds: RefObject<number>;
  animationSeconds: RefObject<number>;
  storyId?: string;
  journal: VillagePlayback;
  onActivityChange: (description: string | null) => void;
  target: CameraTarget;
  selected: Entity | null;
  select: (entity: Entity, storyId?: string) => void;
  reducedMotion: boolean;
}

function geometry(actors: ActorPose[], target: CameraTarget, width: number, height: number, storyId?: string) {
  const resident = actors.find(actor => actor.id === storyId);
  let focus = null;
  if (target === "cipher") {
    const position = actors.find(actor => actor.id === "CIPHER") ?? cipherPosition;
    focus = { x: position.x/TILE-4, y: position.y/TILE-3, w: 8, h: 6 };
  }
  if (target in agentWorkstations) {
    const position = actors.find(actor => actor.id === target) ?? agentWorkstations[target as AgentId];
    focus = { x: position.x/TILE-4, y: position.y/TILE-3, w: 8, h: 6 };
  }
  if (target === "resident" && resident) focus = { x: resident.x/TILE-5, y: resident.y/TILE-4, w: 10, h: 8 };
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
    let drawn = geometry([], "overview", width, height);
    let paintedActors: { id: string; x: number; y: number }[] = [];
    let journal = latest.current.journal;
    let interactions = new InteractionPlayback(journal);
    let lastDescription: string | null = null;
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    resize.observe(surface);
    const draw = () => {
      const { seconds, storyId, target, selected, reducedMotion } = latest.current;
      const time = seconds.current;
      if (journal !== latest.current.journal) {
        journal = latest.current.journal;
        interactions = new InteractionPlayback(journal);
      }
      const poses = interactions.sample(time);
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(width*dpr), h = Math.round(height*dpr);
      if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
      drawn = geometry(poses, target, width, height, storyId);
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
      const actors = poses.map(pose => ({ ...pose,
        selected: pose.region === "HQ" ? selected === pose.id || (pose.id === "CIPHER" && selected === "cipher") :
          selected === "resident" && pose.id === storyId }));
      actors.sort((a, b) => a.y-b.y);
      paintedActors = actors;
      const description = actors.find(actor => actor.selected)?.description ?? null;
      if (lastDescription !== description) {
        lastDescription = description;
        latest.current.onActivityChange(description);
      }
      for (const actor of actors) {
        const atlas = atlases.get(actor.id);
        const waiting = time >= journal.duration && !journal.moments.at(-1)?.state.isFinished;
        const activity = waiting && actor.activity === "walk" ? "idle" : actor.activity;
        const frameTime = waiting ? latest.current.animationSeconds.current : time;
        if (atlas) drawAtlasCharacter(ctx, atlas, actor.x, actor.y, activity, actor.facing, frameTime, actor.selected, reducedMotion);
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
