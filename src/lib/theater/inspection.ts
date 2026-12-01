import type { ParsedSceneLine, SceneVerb } from "@/lib/scene/sceneLanguage";
import { INITIAL_AGENTS, type AgentId } from "./sceneState";
import type { VillagePlayback } from "./villagePlayback";

export type Inspectable = "resident" | "cipher" | "home" | "office" | "workplace" | "neighborhood" | "cafe" | "finance" | "clinic" | "recreation" | AgentId;
export const entityTitles: Record<Inspectable, string> = {
  home: "Garden house", office: "Agent headquarters", resident: "Resident", cipher: "CIPHER",
  cafe:"Café",finance:"Finance office",clinic:"Clinic",recreation:"Recreation room",
  workplace: "Workplace", neighborhood: "Neighborhood", RONIN: "RONIN", SAGE: "SAGE",
  CIPHER: "CIPHER", MUSE: "MUSE", ATLAS: "ATLAS", FORGE: "FORGE", ECHO: "ECHO", SPARK: "SPARK", NEXUS: "NEXUS",
};
export const agentEvidence: Record<AgentId, readonly SceneVerb[]> = {
  RONIN: ["THINK", "DELTA"], SAGE: ["CLAMP"], CIPHER: ["CALC"], MUSE: ["ROLL"],
  ATLAS: ["FORK", "STATUS"], FORGE: ["PROGRESS", "NARRATE"], ECHO: ["CAST", "SAY"],
  SPARK: ["CLAMP", "ERROR"], NEXUS: ["BOOT", "REROUTE", "FINISH"],
};
export interface Evidence { index: number; source: string; summary: string }
export interface InspectorField { label: string; value: string; source?: string }
export interface Inspection { title: string; description: string; fields: InspectorField[]; history: Evidence[]; diary: string | null }

export function sourceAt(journal: VillagePlayback, index: number) {
  const event = journal.moments[index].event!;
  return `${event.scope.storyId ?? "HQ"}${event.scope.quarter !== undefined ? ` · Q${event.scope.quarter}` : ""} · ${event.verb} · Event ${index}`;
}
function value(event: ParsedSceneLine, key: string): string | undefined {
  const input = event.args[key];
  return typeof input === "string" || typeof input === "number" ? String(input) : undefined;
}
function number(event: ParsedSceneLine, key: string): string | undefined {
  const input = value(event, key);
  return input !== undefined && input.trim() !== "" && Number.isFinite(Number(input)) ? Number(input).toLocaleString("en-US") : undefined;
}

// Public fields only: never render monitorData, raw operations or arbitrary args.
export function eventSummary(journal: VillagePlayback, index: number): string {
  const { event, state } = journal.moments[index];
  if (!event) return "";
  const { verb, scope } = event;
  const get = (key: string) => value(event,key) ?? "Not recorded";
  switch (verb) {
    case "FORK": return get("label");
    case "ROLL": return get("title");
    case "CALC": return `Closing balance: ${number(event,"cash1") ?? "Not recorded"}`;
    case "SAY": return state.stories[scope.storyId ?? ""]?.lastDiary ?? "Diary unavailable";
    case "DELTA": return `Changes · Happiness ${get("joy")} · Health ${get("hp")} · Relationships ${get("rel")} · Career ${get("car")}`;
    case "CLAMP": return `Final stats · Happiness ${get("joy")} · Health ${get("hp")} · Relationships ${get("rel")} · Career ${get("car")}`;
    case "STATUS": return `Status: ${get("st")}`;
    case "THINK": return "Drafting quarterly changes";
    case "CAST": return `Cast definition: ${get("name")} · ${get("role")} · ${get("trait")}`;
    case "PROGRESS": return `Completed ${get("done")} / ${get("total")} quarters`;
    case "NARRATE": return `Report phase: ${get("phase")}`;
    case "ERROR": return `Recorded error: ${get("code")}`;
    case "REROUTE": return "Recorded provider reroute";
    case "BOOT": return `Session opened: ${get("stories")} lives · ${get("quarters")} quarters`;
    case "FINISH": return "Session completed";
    case "END": return `Outcome: ${get("st")} · Balance ${number(event,"cash") ?? "Not recorded"}`;
    default: return "Quarter completed";
  }
}

export function inspectEntity(journal: VillagePlayback, cursor: number, entity: Inspectable, storyId?: string): Inspection {
  const index = Math.max(0,Math.min(cursor,journal.moments.length-1));
  const state = journal.moments[index].state;
  const agentId = entity === "cipher" ? "CIPHER" : entity in INITIAL_AGENTS ? entity as AgentId : null;
  const story = storyId ? state.stories[storyId] : undefined;
  const history: Evidence[] = [];
  const latest = new Map<SceneVerb, number>();
  for (let i=index; i>0; i--) {
    const event = journal.moments[i].event!;
    const relevant = agentId ? agentEvidence[agentId].includes(event.verb) : entity === "office" ?
      !event.scope.storyId || event.verb === "CALC" || event.verb === "CLAMP" : event.scope.storyId === storyId;
    if (!relevant) continue;
    if (!latest.has(event.verb)) latest.set(event.verb,i);
    if (history.length < 5 && event.verb !== "DONE") history.push({ index:i,source:sourceAt(journal,i),summary:eventSummary(journal,i) });
  }
  const fields: InspectorField[] = [];
  const field = (label: string, verb: SceneVerb, key: string, numeric = false) => {
    const at = latest.get(verb);
    const event = at !== undefined ? journal.moments[at].event! : null;
    fields.push({ label, value:event ? (numeric ? number(event,key) : value(event,key)) ?? "Not recorded" : "Not recorded", source:at !== undefined ? sourceAt(journal,at) : undefined });
  };
  let description: string;
  if (agentId) {
    description = INITIAL_AGENTS[agentId].role;
    fields.push({ label:"Latest recorded activity",value:history[0]?.summary ?? "No activity recorded",source:history[0]?.source });
    if (agentId === "CIPHER") {
      field("Opening balance","CALC","cash0",true); field("Monthly income","CALC","inc",true);
      field("Monthly expenses","CALC","exp",true); field("Event cash adjustment","CALC","evc",true); field("Closing balance","CALC","cash1",true);
    }
    if (agentId === "RONIN" || agentId === "SAGE" || agentId === "SPARK") {
      const verb = agentId === "RONIN" ? "DELTA" : "CLAMP";
      for (const [label,key] of [["Happiness","joy"],["Health","hp"],["Relationships","rel"],["Career","car"]]) field(label,verb,key,true);
    }
  } else if (entity === "office") {
    description = "Shared workstations, research shelves and meeting table. Meetings visualize recorded agent handoffs.";
    fields.push({ label:"Map location",value:"HQ · agent headquarters" }, { label:"Agents",value:Object.keys(INITIAL_AGENTS).join(" · ") });
  } else {
    const facilities: Partial<Record<Inspectable,string>> = {
      cafe:"Neighborhood café with a table for breaks.",finance:"Neighborhood finance office with a service desk.",
      clinic:"Neighborhood clinic with an examination couch.",recreation:"Neighborhood recreation room with a board-game table.",
    };
    description = facilities[entity] ?? (entity === "home" ? "Home with kitchen, sofa and bedroom. Daily routines are ambient activity." :
      entity === "workplace" ? "Workplace with shared desks. Explore the branch's recorded decision and events below." :
      entity === "neighborhood" ? "Branch neighborhood with a home, workplace, café, finance office, clinic, recreation room and garden." : "The resident represents this recorded life branch.");
    fields.push({ label:"Map location",value:storyId ? `${storyId} · ${entity === "resident" ? "Resident" : entityTitles[entity]}` : "No branch selected" });
    if (!story) return { title:entityTitles[entity],description,fields,history:[],diary:null };
    field("Decision","FORK","label"); field("Location","FORK","loc"); field("Persona","FORK","seed");
    const cashVerb = (latest.get("END") ?? -1) > (latest.get("CALC") ?? -1) ? "END" : "CALC";
    field("Balance",cashVerb,cashVerb === "END" ? "cash" : "cash1",true);
    if (entity === "resident" || entity === "neighborhood") {
      for (const [label,key] of [["Happiness","joy"],["Health","hp"],["Relationships","rel"],["Career","car"]]) field(label,"CLAMP",key,true);
      field("Status",(latest.get("END") ?? -1) > (latest.get("STATUS") ?? -1) ? "END" : "STATUS","st");
    }
  }
  const diaryAt = latest.get("SAY");
  const diary = !agentId && entity !== "office" && diaryAt !== undefined ? journal.moments[diaryAt].state.stories[storyId!]?.lastDiary ?? null : null;
  return { title:entityTitles[entity],description,fields,history,diary };
}
