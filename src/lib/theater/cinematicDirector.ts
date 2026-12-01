import type { AgentId } from "./sceneState";
import type { VillagePlayback } from "./villagePlayback";

export type CameraTarget = "overview" | "resident" | "home" | "office" | "workplace" | "neighborhood" | "cipher" | AgentId;
export interface Shot {
  key: string;
  start: number;
  target: CameraTarget;
  storyId?: string;
  priority: number;
  caption: string | null;
}

function shotsFor(journal: VillagePlayback, index: number): Shot[] {
  const { event, state, start } = journal.moments[index];
  if (!event) return [];
  const id = event.scope.storyId;
  const story = id ? state.stories[id] : undefined;
  const shot = (target: CameraTarget, priority: number, caption: string | null = null, offset = 0): Shot =>
    ({ key: `${index}/${offset}`, start: start+offset, target, storyId: id, priority, caption });
  switch (event.verb) {
    case "BOOT": return [shot("overview", 3), shot("office", 3, null, 2.4)];
    case "FORK": return [shot("neighborhood", 3, story ? `${id} · ${story.label}` : null)];
    case "ROLL": {
      const target = story?.currentEvent?.ev === "promotion" ? "workplace" :
        story?.currentEvent?.ev === "health_shock" || story?.currentEvent?.ev === "layoff" ? "home" : "resident";
      return [shot(target, story?.currentEvent?.sev === "neu" ? 1 : 4, story?.currentEvent?.title ?? null)];
    }
    case "CALC": return [shot("CIPHER", 1)];
    case "CLAMP": return story && (story.stats.health < 30 || story.stats.happiness < 30) ? [shot("resident", 4)] : [];
    case "STATUS": return story?.isBurnedOut ? [shot("resident", 4)] : [];
    case "SAY": return [shot("resident", 2, story?.lastDiary ?? null)];
    case "END": return [shot("neighborhood", 2)];
    case "FINISH": return [shot("overview", 5)];
    default: return [];
  }
}

// The plan is derived incrementally from recorded operations. Wall-time holds
// coalesce fast playback while seeks select directly from the recorded cursor.
export class CinematicDirector {
  private scanned = 1;
  private shots: Shot[] = [];
  private current: Shot | null = null;
  private pending: Shot | null = null;
  private heldSince = 0;
  private previousTime = 0;

  constructor(private journal: VillagePlayback) {}

  update(time: number, wallSeconds: number, seek = false): Shot {
    while (this.scanned < this.journal.moments.length) {
      this.shots.push(...shotsFor(this.journal, this.scanned++));
    }
    // BOOT adds a second shot inside its own recorded presentation interval.
    const candidate = this.shots.findLast(shot => shot.start <= time) ??
      { key: "establish", start: 0, target: "overview", priority: 3, caption: null } as Shot;
    const elapsed = wallSeconds-this.heldSince;
    const reset = !this.current || seek || time < this.previousTime;
    if (reset) {
      this.current = candidate;
      this.pending = null;
      this.heldSince = wallSeconds;
    } else {
      if (candidate.key !== this.current!.key && (!this.pending || candidate.priority >= this.pending.priority)) this.pending = candidate;
      if (this.pending && (elapsed >= 2.2 || (this.pending.priority > this.current!.priority && elapsed >= 0.8))) {
        this.current = this.pending;
        this.pending = null;
        this.heldSince = wallSeconds;
      }
    }
    this.previousTime = time;
    return { ...this.current!, caption: wallSeconds-this.heldSince < 4 ? this.current!.caption : null };
  }
}
