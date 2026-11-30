"use client";

import { useEffect, useRef, type RefObject } from "react";
import { paintPerson, paintVillage } from "@/lib/theater/villageArt";
import { places, residentPose, TILE, viewport, type TilePoint } from "@/lib/theater/village";

export type Entity = "resident" | "cipher" | "home" | "office";
type CameraTarget = Entity | "overview";
const cipher = { x: 19.5 * TILE, y: 4.4 * TILE };

interface Props {
  seconds: RefObject<number>;
  storyId?: string;
  working: boolean;
  target: CameraTarget;
  selected: Entity | null;
  select: (entity: Entity) => void;
  reducedMotion: boolean;
}

function geometry(time: number, target: CameraTarget, width: number, height: number) {
  const resident = residentPose(time);
  let focus: TilePoint | null = null;
  if (target === "cipher") focus = cipher;
  if (target === "resident") focus = resident;
  if (target === "home" || target === "office") {
    const place = places[target];
    focus = { x: (place.x + place.w / 2) * TILE, y: (place.y + place.h / 2) * TILE };
  }
  return { resident, camera: viewport(width, height, focus) };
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
    paintVillage(layer);
    let id = 0;
    let width = surface.clientWidth, height = surface.clientHeight;
    let drawn = geometry(0, "overview", width, height);
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    resize.observe(surface);
    const draw = () => {
      const { seconds, storyId, working, target, selected, reducedMotion } = latest.current;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(width*dpr), h = Math.round(height*dpr);
      if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
      drawn = geometry(reducedMotion ? 0 : seconds.current, target, width, height);
      const { camera, resident } = drawn;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#233e36";
      ctx.fillRect(0, 0, width, height);
      ctx.translate(camera.left, camera.top);
      ctx.scale(camera.scale, camera.scale);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(background, 0, 0);
      if (selected === "home" || selected === "office") {
        const p = places[selected];
        ctx.strokeStyle = "#fff1ad"; ctx.lineWidth = 1;
        ctx.strokeRect(p.x*TILE + 0.5, p.y*TILE + 0.5, p.w*TILE-1, p.h*TILE-1);
      }
      paintPerson(ctx, cipher.x, cipher.y, working ? "#e1ae5d" : "#52858b", 0, -1, 0, selected === "cipher");
      if (storyId) {
        const color = ({ S1: "#986952", S2: "#628ea5", S3: "#946581", S4: "#668352" })[storyId] ?? "#986952";
        const step = resident.walking ? Math.floor(seconds.current * 6) % 2 : 0;
        paintPerson(ctx, resident.x, resident.y, color, resident.dx, resident.dy, reducedMotion ? 0 : step, selected === "resident");
      }
      id = requestAnimationFrame(draw);
    };
    draw();
    const pick = (e: MouseEvent) => {
      const rect = surface.getBoundingClientRect(), { camera, resident } = drawn;
      const x = (e.clientX - rect.left - camera.left) / camera.scale;
      const y = (e.clientY - rect.top - camera.top) / camera.scale;
      const hit = (p: TilePoint) => Math.abs(p.x - x) <= 7 && y >= p.y-17 && y <= p.y+2;
      if (latest.current.storyId && hit(resident)) return latest.current.select("resident");
      if (hit(cipher)) return latest.current.select("cipher");
      for (const name of ["home", "office"] as const) {
        const p = places[name];
        if (x >= p.x*TILE && x < (p.x+p.w)*TILE && y >= p.y*TILE && y < (p.y+p.h)*TILE)
          return latest.current.select(name);
      }
    };
    surface.addEventListener("click", pick);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
      surface.removeEventListener("click", pick);
    };
  }, []);
  return <div className="village-stage" data-testid="theater-canvas-container">
    <canvas ref={canvas} role="img" aria-label="Garden neighborhood and agent headquarters. Use Inspect to select a building or character." />
  </div>;
}
