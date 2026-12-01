import { formatLine, parseLine, type ParsedSceneLine, type SceneVerb } from "@/lib/scene/sceneLanguage";
import type { SceneOperation } from "@/lib/scene/sceneOperation";
import { VillagePlayback } from "./villagePlayback";
import { historyRecordSchema, historyMetadata, quarterHistory, historyEnd, type HistoryRecord } from "./quarterHistory";

const stages: SceneVerb[] = ["ROLL", "CALC", "THINK", "DELTA", "CLAMP", "STATUS", "SAY", "ERROR", "DONE"];
const required: SceneVerb[] = ["ROLL", "CALC", "CLAMP", "SAY", "DONE"];
interface Quarter {
  operations: Map<string, SceneOperation>;
  size?: number;
}

export class OrderedSceneBuffer {
  readonly journal = new VillagePlayback();
  private boot: ParsedSceneLine | null = null;
  private forks = new Map<string, string>();
  private globals = new Map<string, string>();
  private quarters = new Map<string, Quarter>();
  private ends = new Map<string, string>();
  private finale = new Map<string, string>();
  private seen = new Map<string, string>();
  private records = new Map<string, HistoryRecord>();
  private released = new Set<string>();
  private metadataReady = false;
  private started = false;
  private nextQuarter = 1;
  private nextStory = 0;
  private presented = 0;
  private finished = false;
  issue: string | null = null;
  failure: string | null = null;
  checkpointReplay = false;

  get storyIds() { return [...this.forks.keys()].sort(); }
  get totalQuarters() { return Number(this.boot?.args.quarters) || 20; }
  get expectedStories() { return Number(this.boot?.args.stories) || 4; }
  get total() { return this.expectedStories*this.totalQuarters; }
  get computationComplete() { return this.finale.has("FINISH"); }
  get frontier() {
    return Object.fromEntries(this.storyIds.map(id => {
      let quarter = 0;
      while (quarter < this.totalQuarters && (this.hasQuarter(id, quarter+1) || this.records.has(`${id}/${quarter+1}`))) quarter++;
      return [id, quarter];
    }));
  }
  get computed() { return Object.values(this.frontier).reduce((sum, count) => sum+count, 0); }
  get waitingFor() {
    if (!this.started) return "session metadata";
    if (this.nextQuarter > this.totalQuarters) return "final narration";
    return `${this.storyIds[this.nextStory]} Q${this.nextQuarter}`;
  }

  record(value: unknown, sessionId: string) {
    const result = historyRecordSchema.safeParse(value);
    if (!result.success || result.data.sessionId !== sessionId) return;
    const record = result.data;
    const key = `${record.timelineId}/${record.quarter}`;
    const previous = this.records.get(key);
    if (previous && JSON.stringify(previous) !== JSON.stringify(record)) {
      this.issue = `Conflicting computed history for ${key}.`;
      return;
    }
    this.records.set(key, record);
  }

  restoreHistory(status?: string) {
    for (const [key, record] of this.records) {
      if (!this.boot) this.ingestLines(historyMetadata(record).slice(0,1));
      if (!this.forks.has(record.timelineId)) this.ingestLines(historyMetadata(record).slice(1));
      if (!this.released.has(key) && !this.hasQuarter(record.timelineId, record.quarter)) {
        const operations = quarterHistory(record).map((line, idx) => ({ id: line, line, idx, storyId: record.timelineId, quarter: record.quarter }));
        this.quarters.set(key, { operations: new Map(operations.map(op => [op.id,op])) });
        this.checkpointReplay = true;
      }
      if (status === "completed" && record.quarter === this.totalQuarters && !this.ends.has(record.timelineId)) {
        this.ends.set(record.timelineId, historyEnd(record));
      }
    }
    if (status === "completed") this.finale.set("FINISH", "@* FINISH");
    if (status === "failed") this.failure = "Simulation stopped. Available computed history remains replayable.";
    this.historyReady();
  }

  ingestLines(lines: readonly string[]) {
    const operations: SceneOperation[] = [];
    for (const line of lines) {
      const parsed = parseLine(line);
      if (!parsed) continue;
      const canonical = formatLine(parsed);
      operations.push({ id: canonical, line: canonical, storyId: parsed.scope.storyId ?? "*",
        quarter: parsed.scope.quarter ?? 0, idx: stages.indexOf(parsed.verb) });
    }
    this.ingest(operations);
  }

  ingest(operations: readonly SceneOperation[]) {
    for (const operation of operations) {
      const parsed = parseLine(operation.line);
      if (!parsed) continue;
      if (parsed.verb === "PROGRESS") continue;
      const line = formatLine(parsed);
      const previous = this.seen.get(operation.id);
      if (previous) {
        if (previous !== line) this.issue = "Conflicting event history. Reload this session to reconcile.";
        continue;
      }
      this.seen.set(operation.id, line);
      const id = parsed.scope.storyId;
      if (parsed.verb === "BOOT") this.boot ??= parsed;
      else if (parsed.verb === "FORK" && id) this.forks.set(id, line);
      else if (parsed.verb === "END" && id) this.ends.set(id, line);
      else if (parsed.verb === "FINISH" || parsed.verb === "NARRATE") {
        this.finale.set(parsed.verb === "FINISH" ? "FINISH" : String(parsed.args.phase), line);
      } else if (parsed.scope.kind === "quarter" && id) {
        const key = `${id}/${parsed.scope.quarter}`;
        if (this.released.has(key)) continue;
        const quarter: Quarter = this.quarters.get(key) ?? { operations: new Map() };
        quarter.operations.set(operation.id, { ...operation, line });
        if (operation.quarterSize !== undefined) {
          if (quarter.size !== undefined && quarter.size !== operation.quarterSize) this.issue = `Conflicting history for ${key}.`;
          quarter.size = operation.quarterSize;
        }
        this.quarters.set(key, quarter);
      } else {
        // CAST is immutable shared appearance metadata. REROUTE is transport
        // history and cannot advance any branch's presented quarter.
        this.globals.set(line, line);
      }
    }
    this.flush();
  }

  historyReady() {
    this.metadataReady = true;
    this.flush();
  }

  hasQuarter(id: string, quarter: number) { return this.complete(this.quarters.get(`${id}/${quarter}`)); }

  private ordered(quarter: Quarter) {
    return [...quarter.operations.values()].sort((a,b) => {
      if (quarter.size !== undefined) return a.idx-b.idx;
      const aVerb = parseLine(a.line)!.verb, bVerb = parseLine(b.line)!.verb;
      return stages.indexOf(aVerb)-stages.indexOf(bVerb) || a.line.localeCompare(b.line);
    });
  }

  private complete(quarter?: Quarter) {
    if (!quarter) return false;
    const operations = this.ordered(quarter);
    const verbs = new Set(operations.map(op => parseLine(op.line)!.verb));
    if (!required.every(verb => verbs.has(verb))) return false;
    if (quarter.size === undefined) return true;
    return Number.isInteger(quarter.size) && quarter.size > 0 && quarter.size <= 100 &&
      operations.length === quarter.size && operations.every((op, index) => op.idx === index);
  }

  private flush() {
    if (this.issue || this.finished) return;
    if (!this.started) {
      if (!this.metadataReady || !this.boot || this.forks.size !== this.expectedStories) return;
      this.journal.append([formatLine(this.boot), ...this.storyIds.map(id => this.forks.get(id)!),
        ...[...this.globals.values()].sort()]);
      this.started = true;
    }
    while (this.nextQuarter <= this.totalQuarters) {
      const id = this.storyIds[this.nextStory];
      const quarter = this.quarters.get(`${id}/${this.nextQuarter}`);
      if (!this.complete(quarter)) return;
      this.journal.append([...new Set(this.ordered(quarter!).map(op => op.line))]);
      this.released.add(`${id}/${this.nextQuarter}`);
      this.presented++;
      this.journal.append([`@* PROGRESS done=${this.presented} total=${this.total}`]);
      this.nextStory++;
      if (this.nextStory === this.expectedStories) { this.nextStory = 0; this.nextQuarter++; }
    }
    if (!this.computationComplete || !this.storyIds.every(id => this.ends.has(id))) return;
    this.journal.append([...this.storyIds.map(id => this.ends.get(id)!),
      ...["digest", "gemini", "report", "done", "FINISH"].flatMap(phase => this.finale.has(phase) ? [this.finale.get(phase)!] : [])]);
    this.finished = true;
  }
}
