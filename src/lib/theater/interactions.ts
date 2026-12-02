import type { CharacterActivity, Facing } from "./characterAtlas";
import { facingFor } from "./characterAtlas";
import { INITIAL_AGENTS, type AgentId } from "./sceneState";
import { agentWorkstations, buildingFor, regionFor, type RegionId } from "./world";
import { TILE, type TilePoint } from "./village";
import { sameTile, stepNavigation, type NavigationActor } from "./worldNavigation";
import type { VillagePlayback } from "./villagePlayback";

export const MOVEMENT_STEP = 0.4;
const activityLabels: Record<CharacterActivity, string> = {
  idle: "At", walk: "Walking to", sit: "Sitting at", work: "Working at",
  rest: "Resting on", sleep: "Sleeping in", talk: "Task handoff at", eat: "Eating at",
};
interface ActivityTarget {
  tile: TilePoint;
  activity: CharacterActivity;
  facing: Facing;
  name: string;
  offset?: TilePoint;
}
interface Actor extends NavigationActor {
  previousTile: TilePoint;
  task: ActivityTarget;
  source: string;
  facing: Facing;
  activity: CharacterActivity;
  sequence: number;
  holdUntil: number;
  lastOutcome: string;
  pendingTask: { target: ActivityTarget; source: string } | null;
}
interface Meeting {
  participants: AgentId[];
  arrivedAt: number | null;
  source: string;
}
interface Snapshot {
  tick: number;
  actors: Actor[];
  meeting: Meeting | null;
  pendingMeeting: Meeting | null;
  observedMoment: number;
}
export interface ActorPose {
  id: string;
  region: RegionId;
  x: number;
  y: number;
  tile: TilePoint;
  activity: CharacterActivity;
  facing: Facing;
  description: string;
}

export function residentTargets(region: RegionId): ActivityTarget[] {
  const origin = regionFor(region);
  const cafe = buildingFor("cafe",region), recreation = buildingFor("recreation",region);
  const target = (x: number, y: number, activity: CharacterActivity, facing: Facing, name: string, offset?: TilePoint): ActivityTarget =>
    ({ tile: { x: origin.x+x, y: origin.y+y }, activity, facing, name, offset });
  return [
    target(4, 5, "rest", "south", "sofa", { x: -TILE, y: 0 }),
    target(8, 5, "eat", "north", "kitchen table"),
    target(9, 11, "idle", "south", "garden"),
    target(19, 4, "work", "north", "workplace desk"),
    target(4, 4, "sleep", "west", "bed", { x: -TILE, y: 0 }),
    {tile:cafe.interaction,activity:"eat",facing:"west",name:"café table"},
    {tile:recreation.interaction,activity:"sit",facing:"west",name:"recreation table"},
  ];
}

function deskTarget(agentId: AgentId): ActivityTarget {
  const position = agentWorkstations[agentId];
  return { tile: { x: Math.floor(position.x/TILE), y: Math.floor(position.y/TILE) },
    activity: "sit", facing: "north", name: "workstation" };
}
function assign(actor: Actor, task: ActivityTarget, source: string) {
  if (actor.task.offset && actor.holdUntil > 0) {
    actor.pendingTask = { target: task, source };
    return;
  }
  actor.task = task;
  actor.destination = { ...task.tile };
  actor.source = source;
  actor.holdUntil = -1;
}
function initialActor(id: string, region: RegionId, task: ActivityTarget): Actor {
  return {
    id, region, tile: { ...task.tile }, previousTile: { ...task.tile }, destination: { ...task.tile }, task,
    source: "Ambient", facing: task.facing, activity: task.activity,
    sequence: 0, holdUntil: -1, lastOutcome: "", pendingTask: null,
  };
}

function initialSnapshot(): Snapshot {
  return {
    tick: 0,
    actors: (Object.keys(INITIAL_AGENTS) as AgentId[]).map(id => initialActor(id, "HQ", deskTarget(id))),
    meeting: null, pendingMeeting: null, observedMoment: -1,
  };
}

// Presentation-only simulation. Its input is a read-only scene journal. It
// cannot change simulation records, balances, relationships or provider tasks.
export class InteractionPlayback {
  private state = initialSnapshot();
  private checkpoints = new Map<number, Snapshot>([[0, structuredClone(this.state)]]);
  private prediction: { version: number; state: Snapshot } | null = null;

  constructor(private journal: VillagePlayback) {}

  private advance(state: Snapshot) {
    const time = state.tick*MOVEMENT_STEP;
    const momentIndex = this.journal.indexAt(time);
    const moment = this.journal.moments[momentIndex];
    for (const id of Object.keys(moment.state.stories)) {
      if (state.actors.some(actor => actor.id === id)) continue;
      const region = regionFor(id);
      if (region.id === "HQ") continue;
      const actor = initialActor(id, region.id, residentTargets(region.id)[2]);
      // Spawn inside home, then begin a bounded visual routine.
      actor.tile = { x: region.x+5, y: region.y+5 };
      assign(actor, residentTargets(region.id)[0], "Ambient");
      state.actors.push(actor);
    }
    if (state.observedMoment !== momentIndex) {
      state.observedMoment = momentIndex;
      const handoff = moment.state.activeHandoff;
      if (handoff && moment.event?.scope.kind === "quarter" && ["ROLL", "CALC", "DELTA", "CLAMP"].includes(moment.event.verb)) {
        state.pendingMeeting = {
          participants: [handoff.fromAgent, handoff.toAgent],
          arrivedAt: null, source: `Recorded task handoff · ${handoff.storyId} Q${handoff.quarter}`,
        };
      }
      for (const actor of state.actors.filter(actor => actor.region !== "HQ")) {
        const story = moment.state.stories[actor.id];
        const outcome = story?.currentEvent;
        const key = `${story?.quarter}:${outcome?.ev}`;
        if (!outcome || key === actor.lastOutcome) continue;
        actor.lastOutcome = key;
        if (outcome.ev === "promotion") assign(actor, residentTargets(actor.region)[3], `Recorded event · ${outcome.title}`);
        if (outcome.ev === "health_shock" || outcome.ev === "layoff")
          assign(actor, residentTargets(actor.region)[0], `Recorded event · ${outcome.title}`);
      }
    }
    if (!state.meeting && state.pendingMeeting) {
      state.meeting = state.pendingMeeting;
      state.pendingMeeting = null;
      state.meeting.participants.forEach((id, i) => {
        const actor = state.actors.find(actor => actor.id === id)!;
        assign(actor, { tile: { x: 31+i*2, y: regionFor("HQ").y+6 }, activity: "talk", facing: i === 0 ? "east" : "west", name: "collaboration area" }, state.meeting!.source);
      });
    }
    const meetingActors = state.actors.filter(actor => state.meeting?.participants.includes(actor.id as AgentId));
    if (state.meeting && meetingActors.every(actor => sameTile(actor.tile, actor.destination))) {
      state.meeting.arrivedAt ??= time;
      if (time-state.meeting.arrivedAt >= 2.4) {
        for (const actor of meetingActors) assign(actor, deskTarget(actor.id as AgentId), state.meeting.source);
        state.meeting = null;
      }
    }
    for (const actor of state.actors) {
      const atDestination = sameTile(actor.tile, actor.destination);
      if (atDestination && actor.region !== "HQ") {
        if (actor.holdUntil < 0) actor.holdUntil = time+4;
        if (time >= actor.holdUntil) {
          actor.holdUntil = -1;
          if (actor.pendingTask) {
            const pending = actor.pendingTask;
            actor.pendingTask = null;
            assign(actor, pending.target, pending.source);
          } else {
            actor.sequence = (actor.sequence+1)%residentTargets(actor.region).length;
            assign(actor, residentTargets(actor.region)[actor.sequence], "Ambient");
          }
        }
      }
      if (actor.region === "HQ" && !state.meeting?.participants.includes(actor.id as AgentId)) {
        actor.task.activity = moment.state.agents[actor.id as AgentId].dotColor === "accent" ? "work" : "sit";
        actor.source = "Recorded activity";
      }
    }
    const previous = new Map(state.actors.map(actor => [actor.id, { ...actor.tile }]));
    stepNavigation(state.actors);
    for (const actor of state.actors) {
      const before = previous.get(actor.id)!;
      actor.previousTile = before;
      if (!sameTile(before, actor.tile)) {
        actor.activity = "walk";
        actor.facing = facingFor(actor.tile.x-before.x, actor.tile.y-before.y);
      } else {
        const atDestination = sameTile(actor.tile, actor.destination);
        const waitingForMeeting = state.meeting?.participants.includes(actor.id as AgentId) && state.meeting.arrivedAt === null;
        actor.activity = atDestination && !waitingForMeeting ? actor.task.activity : "idle";
        if (atDestination) actor.facing = actor.task.facing;
      }
    }
    state.tick++;
  }

  private nextSnapshot() {
    const version = this.journal.moments.length;
    if (!this.prediction || this.prediction.version !== version) {
      const state = structuredClone(this.state);
      this.advance(state);
      this.prediction = { version, state };
    }
    return this.prediction.state;
  }

  sample(seconds: number): ActorPose[] {
    const time = Math.max(0, Math.min(seconds, this.journal.duration));
    const tick = Math.floor(time/MOVEMENT_STEP);
    if (tick < this.state.tick || tick-this.state.tick >= 25) {
      let checkpoint = 0;
      for (const cached of this.checkpoints.keys()) if (cached <= tick && cached > checkpoint) checkpoint = cached;
      if (tick < this.state.tick || checkpoint > this.state.tick) {
        this.state = structuredClone(this.checkpoints.get(checkpoint)!);
        this.prediction = null;
      }
    }
    while (this.state.tick < tick) {
      this.state = this.nextSnapshot();
      this.prediction = null;
      if (this.state.tick%25 === 0) this.checkpoints.set(this.state.tick, structuredClone(this.state));
    }
    const next = this.nextSnapshot();
    const fraction = (time-tick*MOVEMENT_STEP)/MOVEMENT_STEP;
    return next.actors.map(actor => {
      const before = actor.previousTile;
      const moving = !sameTile(before, actor.tile);
      const offset = !moving && sameTile(actor.tile, actor.destination) ? actor.task.offset : undefined;
      const alignment = actor.holdUntil < 0 ? 0 :
        Math.max(0, Math.min(1, (time-(actor.holdUntil-4))/MOVEMENT_STEP, (actor.holdUntil-time)/MOVEMENT_STEP));
      return {
        id: actor.id, region: actor.region, tile: before,
        x: (before.x+0.5+(actor.tile.x-before.x)*fraction)*TILE+(offset?.x ?? 0)*alignment,
        y: (before.y+0.75+(actor.tile.y-before.y)*fraction)*TILE+(offset?.y ?? 0)*alignment,
        activity: moving ? "walk" : actor.activity, facing: actor.facing,
        description: `${actor.source} · ${moving ? "Walking to" : activityLabels[actor.activity]} ${actor.task.name}`,
      };
    });
  }
}
