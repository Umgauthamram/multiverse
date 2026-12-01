"use client";

import { useEffect, useRef, type RefObject } from "react";
import { paintPerson, paintVillage } from "@/lib/theater/villageArt";
import { TILE, type TilePoint } from "@/lib/theater/village";
import {
  buildingFor, cipherPosition, pickBuilding, regionFor, regions, residentInWorld,
  screenToWorld, worldCamera, worldTiles,
} from "@/lib/theater/world";

export type Entity = "resident" | "cipher" | "home" | "office" | "workplace" | "neighborhood";
type CameraTarget = Entity | "overview";
interface Props {
  seconds: RefObject<number>;
  storyId?: string;
  storyIds: string[];
  working: boolean;
  target: CameraTarget;
  selected: Entity | null;
  select: (entity: Entity, storyId?: string) => void;
  reducedMotion: boolean;
}

function geometry(time: number, target: CameraTarget, width: number, height: number, storyId?: string) {
  const resident = residentInWorld(time, storyId ?? "S1");
  let focus = null;
  if (target === "cipher") focus = { x: cipherPosition.x/TILE-4, y: cipherPosition.y/TILE-3, w: 8, h: 6 };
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
    paintVillage(layer, worldTiles);
    let id = 0;
    let width = surface.clientWidth, height = surface.clientHeight;
    let drawn = geometry(0, "overview", width, height);
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    resize.observe(surface);
    const draw = () => {
      const { seconds, storyId, storyIds, working, target, selected, reducedMotion } = latest.current;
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
      const actors = storyIds.map(id => {
        const pose = residentInWorld(time, id);
        const shirt = ({ S1: "#986952", S2: "#628ea5", S3: "#946581", S4: "#668352" })[id] ?? "#986952";
        return { id, ...pose, shirt, selected: selected === "resident" && id === storyId };
      });
      actors.push({ id: "HQ", ...cipherPosition, dx: 0, dy: -1, walking: false,
        shirt: working ? "#e1ae5d" : "#52858b", selected: selected === "cipher" });
      actors.sort((a, b) => a.y-b.y);
      for (const actor of actors) {
        const step = actor.walking && !reducedMotion ? Math.floor(time*6)%2 : 0;
        paintPerson(ctx, actor.x, actor.y, actor.shirt, actor.dx, actor.dy, step, actor.selected);
      }
      id = requestAnimationFrame(draw);
    };
    draw();
    const pick = (e: MouseEvent) => {
      const rect = surface.getBoundingClientRect();
      const point = screenToWorld({ x: e.clientX-rect.left, y: e.clientY-rect.top }, drawn.camera);

      const { seconds, reducedMotion, storyIds } = latest.current;
      const hit = (p: TilePoint) => Math.abs(p.x-point.x) <= 7 && point.y >= p.y-17 && point.y <= p.y+2;
      for (const story of storyIds) {
        if (hit(residentInWorld(reducedMotion ? 0 : seconds.current, story))) return latest.current.select("resident", story);
      }
      if (hit(cipherPosition)) return latest.current.select("cipher");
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
