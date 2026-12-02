"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createMockSceneStream, type DemoScenario } from "@/lib/scene/mockSceneStream";
import { VillagePlayback } from "@/lib/theater/villagePlayback";
import { OrderedSceneBuffer } from "@/lib/theater/orderedSceneBuffer";
import { subscribeSceneStream } from "@/lib/scene/subscribeSceneStream";
import { quarterRecording } from "@/lib/theater/quarterRecording";
import { INITIAL_AGENTS } from "@/lib/theater/sceneState";
import { entityTitles as titles, inspectEntity } from "@/lib/theater/inspection";
import { EntityInspector } from "./EntityInspector";
import { playbackDate, significantMoments } from "@/lib/theater/worldHud";
import type { TilePoint } from "@/lib/theater/village";
import type { CameraCommand } from "@/lib/theater/cameraController";
import { VillageStage, type Entity } from "./VillageStage";
import { RecordedResults,type ResultsTab } from "./RecordedResults";
import { finaleReady } from "@/lib/theater/recordedFinale";
import { worldEvolution } from "@/lib/theater/worldEvolution";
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

export function TheaterView(props: TheaterViewProps) {
  return <WorldSession key={JSON.stringify([props.sessionId, props.streamUrl, props.useMock])} {...props} />;
}

function WorldSession({ sessionId, streamUrl, useMock, reducedMotion, onRevealReady, onExit,
  className }: TheaterViewProps) {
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
  const [resultsTab,setResultsTab] = useState<ResultsTab>("cards");
  const [drained,setDrained] = useState(false);
  const [disconnected, setDisconnected] = useState(false);
  const [recording, setRecording] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [visualActivity, setVisualActivity] = useState<string | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>({ revision: 0, action: "cinematic", target: "overview" });
  const [seekRevision, setSeekRevision] = useState(0);
  const [mapOpen,setMapOpen] = useState(false);
  const [fullscreen,setFullscreen] = useState(false);
  const [fullscreenAvailable,setFullscreenAvailable] = useState(false);
  const [fullscreenMessage,setFullscreenMessage] = useState<string | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const moment = journal.moments[index] ?? journal.moments[0];
  const { state } = moment;
  const storyId = manual && branch ? branch : moment.storyId;
  const story = storyId ? state.stories[storyId] : undefined;
  const inspection = useMemo(() => {
    if (!selection) return null;
    const model = inspectEntity(journal,index,selection,storyId);
    if (["home","workplace","resident","neighborhood"].includes(selection))
      for (const variant of worldEvolution(journal,index).filter(variant => variant.storyId === storyId && (selection === "resident" || selection === "neighborhood" || selection === variant.target)))
        model.fields.push({label:`World · ${variant.label}`,value:"Visual marker",source:variant.source});
    return model;
  }, [journal,index,selection,storyId]);
  const inspectControl = useRef<HTMLSelectElement>(null);
  const resultsControl = useRef<HTMLButtonElement>(null);
  const markers = useMemo(() => significantMoments(journal,duration),[journal,duration]);
  const markerListId = useId();

  useEffect(() => {
    setFullscreenAvailable(!!shell.current?.requestFullscreen && document.fullscreenEnabled);
    const changed = () => setFullscreen(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange",changed);
    return () => document.removeEventListener("fullscreenchange",changed);
  },[]);
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === shell.current) await document.exitFullscreen();
      else await shell.current?.requestFullscreen();
      setFullscreenMessage(null);
    } catch { setFullscreenMessage("Fullscreen is unavailable in this browser. You can keep exploring here."); }
  }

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
        setDrained(finaleReady(journal,seconds.current));
        setPlaying(false);
        return;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [journal, playing, speed, recording]);

  useEffect(() => { if (drained) onRevealReady?.(); }, [drained, onRevealReady]);

  function seek(to: number) {
    const next = Math.max(0, Math.min(journal.moments.length-1, to));
    seconds.current = journal.moments[next].start;
    setIndex(next);
    setCards(false);
    setDrained(false);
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
  function locate(point: TilePoint) {
    setManual(true); setBranch(storyId);
    setCameraCommand(command => ({...command,revision:command.revision+1,action:"locate",point}));
  }
  const quarter = state.stories[moment.storyId ?? ""]?.quarter ?? 0;
  const playbackStatus = disconnected ? "Reconnecting" : state.isFinished ? "Simulation complete" :
    !playing ? "Paused" : index === journal.moments.length-1 ? `Computing ${computation.waiting}` : "Playing recorded events";
  return <div ref={shell} className={`village-shell ${className ?? ""}`} data-testid="theater-view" onKeyDown={event => {
    if ((event.target as HTMLElement).tagName !== "CANVAS") return;
    if (event.repeat) return;
    if (event.code === "Space") { event.preventDefault(); setPlaying(value => !value); }
    if (event.key.toLowerCase() === "m") { event.preventDefault(); setMapOpen(value => !value); }
  }}>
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
        suspended={cards}
        mapOpen={mapOpen} closeMap={() => setMapOpen(false)} locate={locate}
        cameraCommand={cameraCommand} seekRevision={seekRevision}
        onManualCamera={() => { setManual(true); setBranch(storyId); }} onCaptionChange={setCaption}
        animationSeconds={animationSeconds}
        onActivityChange={setVisualActivity} selected={selection} select={select} reducedMotion={!!reducedMotion || quiet} />
      <div className="village-tools" inert={cards}>
        <button onClick={() => select(null)}>Overview</button>
        <button aria-label="Zoom in" onClick={() => {
          setManual(true); setBranch(storyId);
          setCameraCommand(command => ({ ...command, revision: command.revision+1, action: "zoom-in" }));
        }}>+</button>
        <button aria-label="Zoom out" onClick={() => {
          setManual(true); setBranch(storyId);
          setCameraCommand(command => ({ ...command, revision: command.revision+1, action: "zoom-out" }));
        }}>−</button>
        <select ref={inspectControl} aria-label="Inspect" value={selection ?? ""} onChange={e => select(e.target.value as Entity)}>
          <option value="" disabled>Inspect…</option>
          {Object.entries(titles).filter(([key]) => key !== "cipher" && (key !== "resident" || story)).map(([key, title]) =>
            <option value={key} key={key}>{title}</option>)}
        </select>
        {manual && <button onClick={resumeCinematic}>Resume cinematic</button>}
        <button aria-expanded={mapOpen} onClick={() => setMapOpen(value => !value)}>Map</button>
      </div>
      {selection && inspection && <EntityInspector model={inspection} activity={visualActivity} inert={cards}
        follow={selection === "resident" || selection in INITIAL_AGENTS || selection === "cipher" ? () => select(selection,storyId) : undefined}
        close={() => { setSelection(null); inspectControl.current?.focus(); }} />}
      {!manual && caption && <div className="village-caption" role="status">{caption}</div>}
      {drained && !cards && !selection && <div className="village-finale-banner" role="status">Recorded lives complete · Explore the world or open the results.</div>}
      {cards && drained && <RecordedResults journal={journal} cursor={index} sessionId={sessionId} demo={demo}
        tab={resultsTab} setTab={setResultsTab} close={() => {setCards(false);resultsControl.current?.focus();}} replay={() => {seek(1);setPlaying(true);}} />}
    </section>
    <footer className="village-dock">
      {!recording && <p className="village-computation" role="status">
        Computed {computation.done}/{computation.total} quarters · Presented {state.progress.done}/{computation.total}
        {computation.checkpointReplay && " · Recorded quarter checkpoints"}
        {computation.issue && ` · ${computation.issue}`}
      </p>}
      <label className="village-time">{playbackDate(quarter)}
        <input aria-label="Event timeline" type="range" min={0} max={journal.moments.length-1} value={index}
          list={markerListId}
          onChange={e => { setPlaying(false); seek(Number(e.target.value)); }} />
        <datalist id={markerListId}>{markers.map(marker => <option key={marker.index} value={marker.index} label={marker.label} />)}</datalist>
      </label>
      <div className="village-controls">
        <button onClick={() => { seek(1); setPlaying(true); }}>Restart</button>
        <button aria-label="Previous event" onClick={() => { seek(index-1); setPlaying(false); }}>‹</button>
        <button onClick={() => {
          if (!playing && seconds.current >= duration && (recording || state.isFinished)) seek(1);
          setPlaying(!playing);
        }}>{playing ? "Pause" : "Play"}</button>
        <button aria-label="Next event" onClick={() => { seek(index+1); setPlaying(false); }}>›</button>
        <select aria-label="Jump to recorded event" value="" onChange={event => { seek(Number(event.target.value)); setPlaying(false); }}>
          <option value="" disabled>Key events…</option>
          {markers.map(marker => <option key={marker.index} value={marker.index}>{marker.label}</option>)}
        </select>
        <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 2, 5, 10].map(n => <option key={n} value={n}>{n}×</option>)}
        </select>
        <button disabled={!duration} onClick={() => { seek(journal.moments.length-1); setPlaying(true); }}>Return to live</button>
        {drained && <button ref={resultsControl} onClick={() => {setPlaying(false);setCards(true);setResultsTab("cards");}}>Life Cards</button>}
        <button disabled={!fullscreenAvailable} onClick={toggleFullscreen}>{fullscreen ? "Exit fullscreen" : "Fullscreen"}</button>
        <span className="village-camera-mode">{manual ? "Manual camera" : "Cinematic camera"}</span>
        <details className="village-log"><summary>Agent activity</summary><div>
          <p>{Object.values(state.agents).map(a => a.name).join(" · ")}</p>
          <LiveTicker ticker={state.ticker} />
        </div></details>
        <span className="village-framing">Reflective Simulation Engine, Not a Future Prediction</span>
      </div>
      {fullscreenMessage && <p role="status">{fullscreenMessage} <button aria-label="Dismiss fullscreen message" onClick={() => setFullscreenMessage(null)}>×</button></p>}
    </footer>
  </div>;
}
