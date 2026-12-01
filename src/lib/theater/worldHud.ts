import { worldWidth, worldHeight, type WorldCamera } from "./world";
import type { VillagePlayback } from "./villagePlayback";
import { eventSummary, sourceAt } from "./inspection";

export function minimapViewport(camera: WorldCamera, width: number, height: number) {
  const x = Math.max(0,Math.min(worldWidth,-camera.left/camera.scale));
  const y = Math.max(0,Math.min(worldHeight,-camera.top/camera.scale));
  return {x,y,w:Math.max(0,Math.min(worldWidth,(width-camera.left)/camera.scale)-x),h:Math.max(0,Math.min(worldHeight,(height-camera.top)/camera.scale)-y)};
}
export function minimapPoint(x: number,y: number,width: number,height: number) {
  return {x:Math.max(0,Math.min(1,x/Math.max(1,width)))*worldWidth,y:Math.max(0,Math.min(1,y/Math.max(1,height)))*worldHeight};
}
export function playbackDate(quarter: number) {
  return quarter > 0 ? `Year ${Math.ceil(quarter/4)} · Q${(quarter-1)%4+1} · Month ${quarter*3}` : "Opening · Month 0";
}
export function significantMoments(journal: VillagePlayback, throughTime = journal.duration) {
  return journal.moments.flatMap((moment,index) => {
    const event = moment.event;
    if (moment.start > throughTime || !event || !["FORK","END","FINISH","ROLL"].includes(event.verb) || (event.verb === "ROLL" && event.args.sev === "neu")) return [];
    return [{index,label:`${sourceAt(journal,index)} · ${eventSummary(journal,index).slice(0,80)}`}];
  });
}
