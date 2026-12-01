import type { VillagePlayback } from "./villagePlayback";
import { sourceAt } from "./inspection";

export interface WorldVariant { storyId:string; target:"home" | "workplace"; label:string; source:string; index:number; tone:"warm" | "quiet" }

// Decorations are a projection of recorded events, never new world facts.
// Re-folding an earlier cursor removes every later decoration.
export function worldEvolution(journal: VillagePlayback, cursor: number): WorldVariant[] {
  const variants = new Map<string,WorldVariant>();
  for (let index=1; index<=Math.min(cursor,journal.moments.length-1); index++) {
    const {event,state} = journal.moments[index];
    const storyId = event?.scope.storyId;
    if (!event || !storyId) continue;
    const set = (key:string,target:WorldVariant["target"],label:string,tone:WorldVariant["tone"]) => variants.set(`${storyId}/${key}`,{storyId,target,label,tone,source:sourceAt(journal,index),index});
    if (event.verb === "ROLL") {
      variants.delete(`${storyId}/health`);
      if (event.args.ev === "promotion") set("career","workplace","Promotion recorded","warm");
      if (event.args.ev === "layoff") set("career","workplace","Layoff recorded","quiet");
      if (event.args.ev === "health_shock") set("health","home","Health setback recorded","quiet");
    }
    if (event.verb === "STATUS") {
      if (state.stories[storyId]?.isBurnedOut) set("rest","home","Burnout recorded","quiet");
      else variants.delete(`${storyId}/rest`);
    }
  }
  return [...variants.values()];
}
