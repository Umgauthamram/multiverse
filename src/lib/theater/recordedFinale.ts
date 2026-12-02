import type { VillagePlayback } from "./villagePlayback";
import { sourceAt } from "./inspection";
import type { StoredOutcome } from "./sessionResults";

export interface RecordedOutcome {
  id:string; label:string; location:string; quarter:number; cash:number | null;
  stats:{happiness:number;health:number;relationships:number;career:number} | null;
  status:string | null; source:string | null; complete:boolean;
}
export function finaleReady(journal: VillagePlayback, seconds: number) {
  const state = journal.moments.at(-1)!.state;
  const stories = Object.values(state.stories);
  const quarters = state.session?.quarters ?? 0;
  return state.isFinished && seconds >= journal.duration && stories.length === state.session?.stories && quarters > 0 && stories.every(story => {
    const completed = new Set(quarterCheckpoints(journal,story.storyId).map(point => point.quarter));
    return story.finished && Array.from({length:quarters},(_,index) => index+1).every(quarter => completed.has(quarter));
  });
}
export function recordedOutcomes(journal: VillagePlayback, cursor = journal.moments.length-1): RecordedOutcome[] {
  const state = journal.moments[cursor].state;
  return Object.values(state.stories).map(story => {
    const events = journal.moments.slice(0,cursor+1);
    const end = events.findLastIndex(moment => moment.event?.scope.storyId === story.storyId && moment.event.verb === "END");
    const calc = events.findLastIndex(moment => moment.event?.scope.storyId === story.storyId && moment.event.verb === "CALC");
    const clamp = events.findLastIndex(moment => moment.event?.scope.storyId === story.storyId && moment.event.verb === "CLAMP");
    const status = events.findLastIndex(moment => moment.event?.scope.storyId === story.storyId && moment.event.verb === "STATUS");
    return {id:story.storyId,label:story.label,location:story.location,quarter:story.quarter,
      cash:end >= 0 || calc >= 0 ? story.currentSavings : null,stats:clamp >= 0 ? story.stats : null,
      status:end >= 0 || status >= 0 ? story.status : null,source:end >= 0 ? sourceAt(journal,end) : null,complete:end >= 0};
  });
}
export function quarterCheckpoints(journal: VillagePlayback, storyId:string, cursor = journal.moments.length-1) {
  return journal.moments.slice(0,cursor+1).flatMap((moment,index) =>
    moment.event?.verb === "DONE" && moment.event.scope.storyId === storyId ? [{index,quarter:moment.event.scope.quarter!,story:moment.state.stories[storyId]}] : []);
}
export function compareStored(outcome: RecordedOutcome, stored?:StoredOutcome) {
  if (!stored) return "Stored summary unavailable";
  if (!outcome.stats || outcome.cash === null) return "Incomplete playback evidence";
  return stored.timelineId === outcome.id && stored.totalQuartersCompleted === outcome.quarter && stored.finalSavings === outcome.cash &&
    Object.entries(outcome.stats).every(([key,value]) => stored.finalStats[key as keyof typeof stored.finalStats] === value) ?
    "Matches stored outcome" : "Stored values differ from playback";
}
