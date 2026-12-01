import { parseLine, type ParsedSceneLine } from "@/lib/scene/sceneLanguage";
import { createInitialSceneState, reduceSceneState, type SceneState } from "./sceneState";

interface Moment {
  state: SceneState;
  event: ParsedSceneLine | null;
  storyId: string | undefined;
  start: number;
}

// Immutable projections share unchanged branches. A seek only needs a binary
// search, including while new batches are arriving.
export class VillagePlayback {
  readonly moments: Moment[] = [{ state: createInitialSceneState(), event: null, storyId: undefined, start: 0 }];
  duration = 0;

  append(lines: readonly string[]) {
    for (const line of lines) {
      const event = parseLine(line);
      if (!event) continue;
      const previous = this.moments[this.moments.length - 1];
      const state = reduceSceneState(previous.state, event, this.moments.length);
      const start = this.duration;
      this.moments.push({ state, event, start, storyId: event.scope.storyId ?? previous.storyId });
      this.duration += event.verb === "BOOT" ? 4.8 : event.verb === "FORK" ? 2.6 :
        event.verb === "SAY" || event.verb === "ROLL" ? 3 : 0.85;
    }
  }

  indexAt(seconds: number) {
    let low = 0, high = this.moments.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (this.moments[mid].start <= seconds) low = mid;
      else high = mid - 1;
    }
    return low;
  }
}
