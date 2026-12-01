import type { VillagePlayback } from "./villagePlayback";
import type { ActorPose } from "./interactions";
import type { WorldCamera } from "./world";
import { eventSummary, sourceAt } from "./inspection";

export interface Bubble { id: number; actorId: string; label: string; text: string; opacity: number; priority: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface PlacedBubble extends Bubble, Rect { lines: string[]; anchor: { x: number; y: number } }

export function dialogueAt(journal: VillagePlayback, time: number): Bubble[] {
  const bubbles: Bubble[] = [];
  const seen = new Set<string>();
  for (let i=journal.indexAt(time); i>0; i--) {
    const moment = journal.moments[i];
    const age = time-moment.start;
    if (age >= 4) break;
    const event = moment.event!;
    let actorId: string | undefined;
    let text = eventSummary(journal,i);
    let label = sourceAt(journal,i);
    let priority = 1;
    if (event.verb === "SAY" && event.args.who === "you") {
      actorId = event.scope.storyId;
      text = moment.state.stories[actorId ?? ""]?.lastDiary ?? "";
      label = `${event.scope.storyId} · Recorded diary · Q${event.scope.quarter}`;
      priority = 3;
    } else if (event.verb === "ROLL") { actorId = event.scope.storyId; priority = 2; }
    else if (event.verb === "CALC") actorId = "CIPHER";
    else if (event.verb === "CLAMP") { actorId = "SAGE"; text = "Quarterly stats recorded"; }
    else if (event.verb === "ERROR") { actorId = "SPARK"; priority = 4; }
    if (!actorId || !text || seen.has(actorId)) continue;
    seen.add(actorId);
    bubbles.push({ id:i,actorId,label,text,priority,opacity:Math.min(1,(4-age)/0.6) });
  }
  return bubbles.sort((a,b) => b.priority-a.priority || b.id-a.id);
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
export function bubbleLines(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  // Prefer word boundaries, with character wrapping for long unbroken tokens.
  for (const character of text.replace(/\s+/g," ")) {
    if (measure(line+character) > width && line) {
      const space = line.lastIndexOf(" ");
      if (space > 0) { lines.push(line.slice(0,space).trim()); line = line.slice(space+1); }
      else { lines.push(line.trim()); line = ""; }
    }
    line += character;
    if (lines.length === 3) break;
  }
  if (lines.length < 3 && line) lines.push(line.trim());
  else if (lines.length === 3) {
    let last = lines[2];
    while (last && measure(last+"…") > width) last = last.slice(0,-1);
    lines[2] = last+"…";
  }
  return lines;
}

export function placeBubbles(bubbles: Bubble[], actors: ActorPose[], camera: WorldCamera, width: number, height: number, measure: (text: string) => number, obstacles: Rect[] = []): PlacedBubble[] {
  const placed: PlacedBubble[] = [];
  const safeTop = width < 650 ? 96 : 52;
  const sprites = actors.map(actor => ({ x:camera.left+(actor.x-10)*camera.scale,y:camera.top+(actor.y-24)*camera.scale,w:20*camera.scale,h:26*camera.scale }));
  for (const bubble of bubbles) {
    const actor = actors.find(actor => actor.id === bubble.actorId);
    if (!actor) continue;
    const anchor = { x:camera.left+actor.x*camera.scale,y:camera.top+(actor.y-24)*camera.scale };
    if (anchor.x < 0 || anchor.x > width || anchor.y < safeTop || anchor.y > height) continue;
    const w = Math.min(250,width-16);
    if (w < 100) continue;
    const lines = bubbleLines(bubble.text,w-24,measure);
    const h = 32+lines.length*16;
    const centers = [anchor.x-w/2,anchor.x-w-12,anchor.x+12];
    const candidates = centers.map(x => ({ x:Math.max(8,Math.min(width-w-8,x)),y:anchor.y-h-8,w,h }));
    candidates.push({x:Math.max(8,Math.min(width-w-8,anchor.x-w/2)),y:camera.top+(actor.y+4)*camera.scale+8,w,h});
    const rect = candidates.find(rect => rect.y >= safeTop && rect.y+rect.h <= height-8 &&
      ![...obstacles,...sprites,...placed].some(other => overlaps(rect,other)));
    if (rect) placed.push({ ...bubble,...rect,lines,anchor });
    if (placed.length === 2) break;
  }
  return placed;
}

export function drawBubbles(ctx: CanvasRenderingContext2D, bubbles: PlacedBubble[]) {
  ctx.save();
  for (const bubble of bubbles) {
    ctx.globalAlpha = bubble.opacity;
    ctx.fillStyle = "#20342ff5"; ctx.strokeStyle = "#c7c9a4"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(bubble.x,bubble.y,bubble.w,bubble.h,7); ctx.fill(); ctx.stroke();
    ctx.font = "600 10px system-ui"; ctx.textAlign = "left"; ctx.fillStyle = "#cbd8bd";
    ctx.fillText(bubble.label,bubble.x+12,bubble.y+16,bubble.w-24);
    ctx.font = "12px system-ui"; ctx.fillStyle = "#fff5df";
    bubble.lines.forEach((line,index) => ctx.fillText(line,bubble.x+12,bubble.y+34+index*16));
  }
  ctx.restore();
}
