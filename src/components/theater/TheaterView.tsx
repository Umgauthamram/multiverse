"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createMockSceneStream, type DemoScenario } from "@/lib/scene/mockSceneStream";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import { OrderedSceneBuffer } from "@/lib/theater/orderedSceneBuffer";
import { subscribeSceneStream } from "@/lib/scene/subscribeSceneStream";
import { quarterRecording } from "@/lib/theater/quarterRecording";
import { INITIAL_AGENTS, type AgentId } from "@/lib/theater/sceneState";
import type { CameraCommand } from "@/lib/theater/cameraController";
import { VillageStage, type Entity } from "./VillageStage";
import { LifeCards } from "./LifeCards";
import { LiveTicker } from "./LiveTicker";

export interface TheaterViewProps {
  sessionId?: string;
  streamUrl?: string;
  useMock?: boolean;
  onRevealReady?: () => void;
  onRevealComplete?: () => void;
  onOpenTimeline?: (storyId: string) => void;
  onSkip?: () => void;
  onExit?: () => void;
  reducedMotion?: boolean;
  className?: string;
}

const titles: Record<Entity, string> = {
  home: "Garden house", office: "Agent headquarters", resident: "Resident", cipher: "CIPHER",
  workplace: "Workplace", neighborhood: "Neighborhood",
  RONIN: "RONIN", SAGE: "SAGE", CIPHER: "CIPHER", MUSE: "MUSE", ATLAS: "ATLAS",
  FORGE: "FORGE", ECHO: "ECHO", SPARK: "SPARK", NEXUS: "NEXUS",
};

export function TheaterView(props: TheaterViewProps) {
  return <WorldSession key={JSON.stringify([props.sessionId, props.streamUrl, props.useMock])} {...props} />;
}

function WorldSession({ sessionId, streamUrl, useMock, reducedMotion, onRevealReady, onExit,
  onRevealComplete, onOpenTimeline, className }: TheaterViewProps) {
  const demo = useMock || !sessionId;
  const [journal, setJournal] = useState(() => new VillagePlayback());
  const [duration, setDuration] = useState(0);
  const [index, setIndex] = useState(0);
  const seconds = useRef(0);
  const animationSeconds = useRef(0);
  const [computation, setComputation] = useState({ done: 0, total: 80, waiting: "session metadata", issue: null as string | null, checkpointReplay: false });
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [manual, setManual] = useState(false);
  const [selection, setSelection] = useState<Entity | null>(null);
  const [branch, setBranch] = useState<string>();
  const [cards, setCards] = useState(false);
  const [disconnected, setDisconnected] = useState(false);
  const [recording, setRecording] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [visualActivity, setVisualActivity] = useState<string | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>({ revision: 0, action: "cinematic", target: "overview" });
  const [seekRevision, setSeekRevision] = useState(0);
  const moment = journal.moments[index] ?? journal.moments[0];
  const { state } = moment;
  const storyId = manual && branch ? branch : moment.storyId;
  const story = storyId ? state.stories[storyId] : undefined;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setQuiet(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const buffer = new OrderedSceneBuffer();
    seconds.current = 0;
    const changed = () => {
      setJournal(buffer.journal);
      setDuration(buffer.journal.duration);
      setComputation({ done: buffer.computed, total: buffer.total, waiting: buffer.waitingFor, issue: buffer.issue ?? buffer.failure, checkpointReplay: buffer.checkpointReplay });
    };
    const append = (lines: string[], excerpt = false) => {
      if (excerpt) {
        const log = new VillagePlayback();
        log.append(lines);
        setJournal(log);
        setDuration(log.duration);
        setRecording(true);
      } else {
        buffer.ingestLines(lines);
        buffer.historyReady();
        changed();
      }
    };
    if (demo) {
      const scenario = new URLSearchParams(window.location.search).get("scenario");
      if (scenario === "quarter") {
        append(quarterRecording, true);
        return;
      }
      return createMockSceneStream({ sessionId: sessionId ?? "village-preview", scenario: scenario as DemoScenario ?? "normal" }).subscribe(append);
    }
    return subscribeSceneStream(sessionId!, streamUrl, buffer, changed, setDisconnected);
  }, [demo, sessionId, streamUrl]);

  useEffect(() => {
    if (!playing) return;
    let id = 0, previous = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(0.1, Math.max(0, (now-previous)/1000));
      seconds.current = Math.min(journal.duration, seconds.current+delta*speed);
      animationSeconds.current += delta;
      previous = now;
      setIndex(journal.indexAt(seconds.current));
      if (seconds.current === journal.duration && (recording || journal.moments.at(-1)?.state.isFinished)) {
        setPlaying(false);
        return;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [journal, playing, speed, recording]);

  useEffect(() => { if (state.isFinished) onRevealReady?.(); }, [state.isFinished, onRevealReady]);

  function seek(to: number) {
    const next = Math.max(0, Math.min(journal.moments.length-1, to));
    seconds.current = journal.moments[next].start;
    setIndex(next);
    setCards(false);
    setSeekRevision(revision => revision+1);
  }
  function select(entity: Entity | null, selectedStoryId?: string) {
    setManual(true);
    setBranch(selectedStoryId ?? storyId);
    setSelection(entity);
    setCameraCommand(command => ({ revision: command.revision+1, action: "focus", target: entity ?? "overview", storyId: selectedStoryId ?? storyId }));
  }
  function resumeCinematic() {
    setManual(false);
    setSelection(null);
    setCameraCommand(command => ({ ...command, revision: command.revision+1, action: "cinematic" }));
  }
  const inspectedAgent = selection && selection in INITIAL_AGENTS ? state.agents[selection as AgentId] :
    selection === "cipher" ? state.agents.CIPHER : null;
  const quarter = story?.quarter ?? 0;
  const recordedCash = journal.moments.slice(0, index+1).some(m =>
    m.event?.scope.storyId === storyId && (m.event?.verb === "CALC" || m.event?.verb === "END"));
  const playbackStatus = disconnected ? "Reconnecting" : state.isFinished ? "Simulation complete" :
    index === journal.moments.length-1 ? `Computing ${computation.waiting}` : "Playing recorded events";
  return <div className={`village-shell ${className ?? ""}`} data-testid="theater-view">
    <header className="village-header">
      <h1>Multiverse Theater</h1>
      <select aria-label="Neighborhood" value={story?.storyId ?? ""} onChange={e => {
        select("neighborhood", e.target.value);
      }}>
        {!story && <option value="">Neighborhoods</option>}
        {Object.values(state.stories).map(s => <option key={s.storyId} value={s.storyId}>{s.storyId} · {s.label}</option>)}
      </select>
      <span className="village-status">{recording ? "Recorded demo · Q1" : `${demo ? "Demo · " : ""}${playbackStatus}`}</span>
      {onExit ? <button onClick={onExit}>Exit</button> : <Link href="/">Exit</Link>}
    </header>
    <section className="village-field" aria-label="Interactive simulation world">
      <VillageStage seconds={seconds} storyId={storyId} journal={journal}
        cameraCommand={cameraCommand} seekRevision={seekRevision}
        onManualCamera={() => { setManual(true); setBranch(storyId); }} onCaptionChange={setCaption}
        animationSeconds={animationSeconds}
        onActivityChange={setVisualActivity} selected={selection} select={select} reducedMotion={!!reducedMotion || quiet} />
      <div className="village-tools">
        <button onClick={() => select(null)}>Overview</button>
        <button aria-label="Zoom in" onClick={() => {
          setManual(true); setBranch(storyId);
          setCameraCommand(command => ({ ...command, revision: command.revision+1, action: "zoom-in" }));
        }}>+</button>
        <button aria-label="Zoom out" onClick={() => {
          setManual(true); setBranch(storyId);
          setCameraCommand(command => ({ ...command, revision: command.revision+1, action: "zoom-out" }));
        }}>−</button>
        <select aria-label="Inspect" value={selection ?? ""} onChange={e => select(e.target.value as Entity)}>
          <option value="" disabled>Inspect…</option>
          {Object.entries(titles).filter(([key]) => key !== "cipher" && (key !== "resident" || story)).map(([key, title]) =>
            <option value={key} key={key}>{title}</option>)}
        </select>
        {manual && <button onClick={resumeCinematic}>Resume cinematic</button>}
      </div>
      {selection && <aside className="village-inspector" aria-label="Entity inspector">
        <button className="village-close" aria-label="Close inspector" onClick={() => setSelection(null)}>×</button>
        <h2>{titles[selection]}</h2>
        {(selection === "resident" || selection in INITIAL_AGENTS || selection === "cipher") &&
          <button onClick={() => select(selection, storyId)}>Follow character</button>}
        {visualActivity && <p>{visualActivity}</p>}
        {inspectedAgent ? <>
          <p>{inspectedAgent.role}</p>
          <p>Recorded activity · {inspectedAgent.statusTag}</p>
          {typeof inspectedAgent.monitorData.formula === "string" && <p>{inspectedAgent.monitorData.formula}</p>}
        </> : selection === "office" ? <>
          <p>Shared workstations and research area</p>
          <p>{Object.values(state.agents).map(agent => agent.name).join(" · ")}</p>
        </> : story ? <>
          <p>{story.storyId} · {story.label}</p><p>{story.location} · {story.personaSeed}</p>
          {recordedCash && <p>Balance · {story.currentSavings.toLocaleString()}</p>}
          {story.currentEvent && <p>{story.currentEvent.title}</p>}
        </> : <p>Awaiting branch creation.</p>}
      </aside>}
      {!manual && caption && <div className="village-caption" role="status">{caption}</div>}
      {cards && state.isFinished && <div className="village-results">
        <button onClick={() => setCards(false)}>Return to world</button>
        <LifeCards stories={state.stories} onOpenTimeline={onOpenTimeline} onCompareAll={onRevealComplete}
          onReplayTheater={() => { seek(1); setPlaying(true); }} />
      </div>}
    </section>
    <footer className="village-dock">
      {!recording && <p className="village-computation" role="status">
        Computed {computation.done}/{computation.total} quarters · Presented {state.progress.done}/{computation.total}
        {computation.checkpointReplay && " · Recorded quarter checkpoints"}
        {computation.issue && ` · ${computation.issue}`}
      </p>}
      <label className="village-time">Quarter {quarter} · Month {quarter*3}
        <input aria-label="Event timeline" type="range" min={0} max={journal.moments.length-1} value={index}
          onChange={e => { setPlaying(false); seek(Number(e.target.value)); }} />
      </label>
      <div className="village-controls">
        <button onClick={() => { seek(1); setPlaying(true); }}>Restart</button>
        <button aria-label="Previous event" onClick={() => { seek(index-1); setPlaying(false); }}>‹</button>
        <button onClick={() => {
          if (!playing && seconds.current >= duration && (recording || state.isFinished)) seek(1);
          setPlaying(!playing);
        }}>{playing ? "Pause" : "Play"}</button>
        <button aria-label="Next event" onClick={() => { seek(index+1); setPlaying(false); }}>›</button>
        <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 2, 5, 10].map(n => <option key={n} value={n}>{n}×</option>)}
        </select>
        <button disabled={!duration} onClick={() => { seek(journal.moments.length-1); setPlaying(true); }}>Return to live</button>
        {state.isFinished && <button onClick={() => setCards(true)}>Life Cards</button>}
        <details className="village-log"><summary>Agent activity</summary><div>
          <p>{Object.values(state.agents).map(a => a.name).join(" · ")}</p>
          <LiveTicker ticker={state.ticker} />
        </div></details>
        <span className="village-framing">Reflective Simulation Engine, Not a Future Prediction</span>
      </div>
    </footer>
  </div>;
}
