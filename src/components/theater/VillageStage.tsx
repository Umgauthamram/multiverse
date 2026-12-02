"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { paintVillage, villagePalettes } from "@/lib/theater/villageArt";
import { appearanceFor, createCharacterAtlas, drawAtlasCharacter } from "@/lib/theater/characterAtlas";
import { INITIAL_AGENTS, type AgentId } from "@/lib/theater/sceneState";
import { InteractionPlayback } from "@/lib/theater/interactions";
import type { VillagePlayback } from "@/lib/theater/villagePlayback";
import { CinematicDirector } from "@/lib/theater/cinematicDirector";
import { CameraController, targetCamera, type CameraCommand } from "@/lib/theater/cameraController";
import { dialogueAt, drawBubbles, placeBubbles } from "@/lib/theater/dialogueBubbles";
import type { Inspectable } from "@/lib/theater/inspection";
import { WorldMinimap } from "./WorldMinimap";
import { worldEvolution,type WorldVariant } from "@/lib/theater/worldEvolution";
import { RenderMetrics } from "@/lib/theater/renderMetrics";
import { TILE, type TilePoint } from "@/lib/theater/village";
import {
  agentWorkstations, buildingFor, buildings, pickBuilding, regionFor, regions,
  screenToWorld, worldTiles,
} from "@/lib/theater/world";

export type Entity = Inspectable;
interface Props {
  seconds: RefObject<number>;
  animationSeconds: RefObject<number>;
  storyId?: string;
  journal: VillagePlayback;
  onActivityChange: (description: string | null) => void;
  cameraCommand: CameraCommand;
  seekRevision: number;
  onManualCamera: () => void;
  onCaptionChange: (caption: string | null) => void;
  selected: Entity | null;
  select: (entity: Entity | null, storyId?: string) => void;
  reducedMotion: boolean;
  mapOpen: boolean;
  closeMap: () => void;
  locate: (point: TilePoint) => void;
  suspended: boolean;
}

export function VillageStage(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const diagnosticOutput = useRef<HTMLOutputElement>(null);
  const [mapView,setMapView] = useState({camera:{left:0,top:0,scale:1},width:1,height:1});
  const latest = useRef(props);
  useEffect(() => { latest.current = props; }, [props]);
  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext("2d", { alpha: false });
    if (!surface || !ctx) return;
    const options = new URLSearchParams(window.location.search);
    const profiling = options.has("perf");
    if (diagnosticOutput.current) diagnosticOutput.current.hidden = !profiling;
    const metrics = new RenderMetrics();
    let reportedAt = 0;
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
    const controller = new CameraController(width, height);
    let paintedCamera = controller.camera;
    let paintedActors: { id: string; x: number; y: number }[] = [];
    let journal = latest.current.journal;
    let interactions = new InteractionPlayback(journal);
    let director = new CinematicDirector(journal);
    let commandRevision = -1;
    let lastSeek = -1;
    let lastShot = "";
    let lastCaption: string | null = null;
    let previousFrame = performance.now();
    let forceCut = false;
    let lastDescription: string | null = null;
    let lastMapUpdate = 0, lastMapKey = "";
    let evolutionIndex = -1;
    let variants: WorldVariant[] = [];
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      controller.resize(width, height);
      forceCut = true;
    });
    resize.observe(surface);
    const draw = () => {
      const { seconds, storyId, selected, cameraCommand, seekRevision } = latest.current;
      const reducedMotion = latest.current.reducedMotion || (profiling && options.get("motion") === "reduce");
      const time = seconds.current;
      const now = performance.now();
      const dt = (now-previousFrame)/1000;
      previousFrame = now;
      if (journal !== latest.current.journal) {
        journal = latest.current.journal;
        interactions = new InteractionPlayback(journal);
        director = new CinematicDirector(journal);
        evolutionIndex = -1;
        forceCut = true;
      }
      const poses = interactions.sample(time);
      const dpr = profiling && options.get("renderDpr") === "2" ? 2 : window.devicePixelRatio || 1;
      const w = Math.round(width*dpr), h = Math.round(height*dpr);
      if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
      const newCommand = commandRevision !== cameraCommand.revision;
      const seek = lastSeek !== seekRevision;
      lastSeek = seekRevision;
      if (newCommand) {
        commandRevision = cameraCommand.revision;
        if (cameraCommand.action === "locate" && cameraCommand.point) controller.locate(cameraCommand.point);
        else if (cameraCommand.action === "zoom-in" || cameraCommand.action === "zoom-out") {
          controller.zoom(cameraCommand.action === "zoom-in" ? 1.35 : 1/1.35, { x: width/2, y: height/2 });
        } else controller.mode = cameraCommand.action === "cinematic" ? "cinematic" : "focus";
      }
      let caption: string | null = null;
      if (controller.mode === "cinematic" && !latest.current.suspended) {
        const shot = director.update(time, now/1000, seek || newCommand);
        const shotChanged = lastShot !== shot.key;
        const desired = targetCamera(shot.target, shot.storyId, poses, width, height);
        const displaced = Math.abs(desired.left-controller.camera.left) > width*0.35 || Math.abs(desired.top-controller.camera.top) > height*0.35;
        if (!reducedMotion || shotChanged || seek || newCommand || forceCut || displaced)
          controller.moveTo(desired, dt, reducedMotion || seek || newCommand || forceCut);
        lastShot = shot.key;
        caption = shot.caption ? `${shot.storyId && shot.target !== "neighborhood" ? shot.storyId+" · " : ""}${shot.caption}` : null;
      } else if (controller.mode === "focus" && !latest.current.suspended) {
        const desired = targetCamera(cameraCommand.target, cameraCommand.storyId, poses, width, height);
        const displaced = Math.abs(desired.left-controller.camera.left) > width*0.35 || Math.abs(desired.top-controller.camera.top) > height*0.35;
        if (!reducedMotion || newCommand || forceCut || displaced)
          controller.moveTo(desired, dt, reducedMotion || forceCut);
      }
      forceCut = false;
      const camera = controller.camera;
      if (latest.current.mapOpen && now-lastMapUpdate > 100) {
        const key = `${camera.left.toFixed(1)}/${camera.top.toFixed(1)}/${camera.scale.toFixed(3)}/${width}/${height}`;
        if (key !== lastMapKey) { lastMapKey = key; setMapView({camera:{...camera},width,height}); }
        lastMapUpdate = now;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#233e36";
      ctx.fillRect(0, 0, width, height);
      ctx.translate(camera.left, camera.top);
      ctx.scale(camera.scale, camera.scale);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(background, 0, 0);
      const momentIndex = journal.indexAt(time);
      if (momentIndex !== evolutionIndex) {variants = worldEvolution(journal,momentIndex);evolutionIndex = momentIndex;}
      for (const variant of variants) {
        const building = buildingFor(variant.target,variant.storyId);
        const x = (building.x+building.w-2)*TILE, y = (building.y+3)*TILE;
        ctx.fillStyle = variant.tone === "warm" ? "#e4c17a" : "#92b2aa";
        ctx.fillRect(x,y,8,12);
        ctx.fillStyle = "#334e45"; ctx.fillRect(x+2,y+2,4,2);ctx.fillRect(x+2,y+6,4,2);
        if (camera.scale >= 1.2) {
          ctx.fillStyle = "#20342f";ctx.fillRect(building.x*TILE+2,(building.y+building.h-1)*TILE,building.w*TILE-4,8);
          ctx.fillStyle = "#fff1cc";ctx.font = "5px system-ui";ctx.textAlign = "center";
          ctx.fillText(variant.label,(building.x+building.w/2)*TILE,(building.y+building.h-1)*TILE+6,building.w*TILE-6);
        }
      }
      paintedCamera = { ...camera };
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
      if (selected && (["home","office","workplace","cafe","finance","clinic","recreation","neighborhood"].includes(selected))) {
        const p = selected === "neighborhood" ? regionFor(storyId) : buildingFor(selected as Parameters<typeof buildingFor>[0], storyId);
        ctx.strokeStyle = "#fff1ad"; ctx.lineWidth = 1;
        ctx.strokeRect(p.x*TILE+0.5, p.y*TILE+0.5, p.w*TILE-1, p.h*TILE-1);
      }
      if (camera.scale >= 1.2) for (const building of buildings) {
        ctx.font = "bold 5px system-ui";
        const x = (building.x+building.w/2)*TILE, y = building.y*TILE+3;
        ctx.fillStyle = "#20342f"; ctx.fillRect(building.x*TILE+2,y-6,building.w*TILE-4,8);
        ctx.fillStyle = "#fff1cc"; ctx.fillText(building.name,x,y,building.w*TILE-6);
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
      // Screen-space labels share the camera transform used for the painted actors.
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.font = "12px system-ui";
      const mapRect = latest.current.mapOpen ? surface.parentElement?.querySelector(".village-minimap")?.getBoundingClientRect() : null;
      const rect = surface.getBoundingClientRect();
      const obstacles = mapRect ? [{x:mapRect.left-rect.left,y:mapRect.top-rect.top,w:mapRect.width,h:mapRect.height}] : [];
      const bubbles = placeBubbles(dialogueAt(journal,time),poses,camera,width,height,text => ctx.measureText(text).width,obstacles);
      drawBubbles(ctx,bubbles);
      if (bubbles.length) caption = null;
      if (lastCaption !== caption) { lastCaption = caption; latest.current.onCaptionChange(caption); }
      if (profiling) {
        metrics.add(performance.now()-now,dt*1000);
        if (diagnosticOutput.current && now-reportedAt > 1000) {
          const sample = metrics.snapshot();
          const bytes = background.width*background.height*4+[...atlases.values()].reduce((sum,atlas) => sum+atlas.width*atlas.height*4,0);
          const heap = (performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize;
          diagnosticOutput.current.textContent = `${sample.samples} frames · CPU p50 ${sample.cpuP50.toFixed(2)} / p95 ${sample.cpuP95.toFixed(2)} / p99 ${sample.cpuP99.toFixed(2)} ms · RAF p95 ${sample.frameP95.toFixed(2)} ms · Art ${(bytes/1048576).toFixed(2)} MiB · DPR ${dpr}${heap ? ` · Heap ${(heap/1048576).toFixed(1)} MiB` : ""}`;
          reportedAt = now;
        }
      }
      id = requestAnimationFrame(draw);
    };
    draw();
    const pick = (e: MouseEvent) => {
      const rect = surface.getBoundingClientRect();
      const point = screenToWorld({ x: e.clientX-rect.left, y: e.clientY-rect.top }, paintedCamera);

      const hit = (p: TilePoint) => Math.abs(p.x-point.x) <= 10 && point.y >= p.y-22 && point.y <= p.y+2;
      for (const actor of [...paintedActors].reverse()) {
        if (!hit(actor)) continue;
        if (actor.id in agentWorkstations) return latest.current.select(actor.id as AgentId);
        return latest.current.select("resident", actor.id);
      }
      const building = pickBuilding(point);
      if (building) return latest.current.select(building.kind, building.region === "HQ" ? undefined : building.region);
    };
    const pointers = new Map<number, TilePoint>();
    let moved = false;
    let down: TilePoint | null = null;
    const pointAt = (event: PointerEvent | WheelEvent) => {
      const rect = surface.getBoundingClientRect();
      return { x: event.clientX-rect.left, y: event.clientY-rect.top };
    };
    const takeOver = () => {
      controller.mode = "free";
      commandRevision = latest.current.cameraCommand.revision;
      forceCut = false;
      latest.current.onManualCamera();
    };
    const pointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      surface.focus({ preventScroll: true });
      surface.setPointerCapture(event.pointerId);
      takeOver();
      const point = pointAt(event);
      pointers.set(event.pointerId, point);
      if (pointers.size === 1) { moved = false; down = point; }
      else moved = true;
    };
    const pointerMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const before = [...pointers.values()];
      const point = pointAt(event);
      pointers.set(event.pointerId, point);
      if (pointers.size === 2) {
        moved = true;
        const after = [...pointers.values()];
        const midpoint = (points: TilePoint[]) => ({ x: (points[0].x+points[1].x)/2, y: (points[0].y+points[1].y)/2 });
        const distance = (points: TilePoint[]) => Math.hypot(points[0].x-points[1].x, points[0].y-points[1].y);
        const oldCenter = midpoint(before), newCenter = midpoint(after);
        controller.pan(newCenter.x-oldCenter.x, newCenter.y-oldCenter.y);
        controller.zoom(Math.max(1,distance(after))/Math.max(1,distance(before)), newCenter);
      } else if (pointers.size === 1) {
        if (down && Math.hypot(point.x-down.x, point.y-down.y) > 4) moved = true;
        if (moved) controller.pan(point.x-previous.x, point.y-previous.y);
      }
    };
    const pointerUp = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      const click = pointers.size === 1 && !moved && event.type === "pointerup";
      pointers.delete(event.pointerId);
      if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
      if (click) pick(event);
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      takeOver();
      controller.zoom(Math.exp(-Math.max(-200, Math.min(200,event.deltaY))*0.004), pointAt(event));
    };
    const keyDown = (event: KeyboardEvent) => {
      const directions: Record<string, TilePoint> = { ArrowLeft:{x:40,y:0}, ArrowRight:{x:-40,y:0}, ArrowUp:{x:0,y:40}, ArrowDown:{x:0,y:-40} };
      const direction = directions[event.key];
      if (direction) { event.preventDefault(); takeOver(); controller.pan(direction.x,direction.y); }
      if (["+", "=", "-"].includes(event.key)) {
        event.preventDefault(); takeOver();
        controller.zoom(event.key === "-" ? 1/1.3 : 1.3, { x:width/2,y:height/2 });
      }
      if (event.key === "0" || event.key === "Home") {
        event.preventDefault(); takeOver(); latest.current.select(null);
      }
    };
    surface.addEventListener("pointerdown", pointerDown);
    surface.addEventListener("pointermove", pointerMove);
    surface.addEventListener("pointerup", pointerUp);
    surface.addEventListener("pointercancel", pointerUp);
    surface.addEventListener("wheel", wheel, { passive: false });
    surface.addEventListener("keydown", keyDown);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
      surface.removeEventListener("pointerdown", pointerDown);
      surface.removeEventListener("pointermove", pointerMove);
      surface.removeEventListener("pointerup", pointerUp);
      surface.removeEventListener("pointercancel", pointerUp);
      surface.removeEventListener("wheel", wheel);
      surface.removeEventListener("keydown", keyDown);
    };
  }, []);
  return <div className="village-stage" data-testid="theater-canvas-container" inert={props.suspended}>
    <canvas ref={canvas} role="img" tabIndex={0} aria-label="Four life neighborhoods around agent headquarters. Drag or use arrow keys to pan, scroll or press plus and minus to zoom, and press Home for overview. Space plays or pauses. M toggles the map. Use Inspect to select a building or character." />
    <output hidden className="village-diagnostics" ref={diagnosticOutput} aria-label="Rendering diagnostics" />
    {props.mapOpen && <WorldMinimap {...mapView} locate={props.locate} focus={id => props.select(id === "HQ" ? "office" : "neighborhood",id)} close={props.closeMap} />}
  </div>;
}
