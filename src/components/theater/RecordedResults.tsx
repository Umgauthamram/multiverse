"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { VillagePlayback } from "@/lib/theater/villagePlayback";
import { recordedOutcomes,quarterCheckpoints,compareStored } from "@/lib/theater/recordedFinale";
import { sessionResultsSchema,type SessionResults } from "@/lib/theater/sessionResults";
import { inspectEntity } from "@/lib/theater/inspection";

export type ResultsTab = "cards" | "comparison" | "tree" | "report";
const display = (value:number | null | undefined) => value === null || value === undefined ? "Not recorded" : value.toLocaleString("en-US");

export function RecordedResults({journal,cursor,sessionId,demo,tab,setTab,close,replay}: {
  journal:VillagePlayback;cursor:number;sessionId?:string;demo:boolean;tab:ResultsTab;
  setTab:(tab:ResultsTab) => void;close:() => void;replay:() => void;
}) {
  const outcomes = useMemo(() => recordedOutcomes(journal,cursor),[journal,cursor]);
  const [stored,setStored] = useState<SessionResults | null>(null);
  const [message,setMessage] = useState(demo ? "This recorded demo has no stored narrator report." : "Loading stored session results…");
  const [attempt,setAttempt] = useState(0);
  const [detail,setDetail] = useState<{id:string;index:number} | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {closeButton.current?.focus();},[]);
  useEffect(() => {
    if (demo || !sessionId) return;
    const controller = new AbortController();
    fetch(`/api/simulate/results/${encodeURIComponent(sessionId)}`,{signal:controller.signal,cache:"no-store"})
      .then(async response => {if (!response.ok) throw new Error(); return response.json();})
      .then(value => {
        const result = sessionResultsSchema.safeParse(value);
        if (!result.success || result.data.sessionId !== sessionId) throw new Error();
        setStored(result.data); setMessage(result.data.report ? "Stored narrator report" : "No narrator report has been stored yet.");
      }).catch(() => {if (!controller.signal.aborted) setMessage("Stored results are unavailable. Recorded playback outcomes remain available.");});
    return () => controller.abort();
  },[demo,sessionId,attempt]);
  const inspection = detail ? inspectEntity(journal,detail.index,"resident",detail.id) : null;
  return <section className="village-results" aria-label="Recorded simulation results" onKeyDown={event => {if (event.key === "Escape") close();}}>
    <div className="village-result-heading"><h2>Recorded lives · {outcomes.length} outcomes</h2><button ref={closeButton} onClick={close}>Return to world</button></div>
    <p>Balances use recorded currency units. These simulated outcomes support reflection, not prediction.</p>
    <nav aria-label="Result views" className="village-result-tabs">{(["cards","comparison","tree","report"] as const).map(value =>
      <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>{({cards:"Life cards",comparison:"Compare outcomes",tree:"Quarter tree",report:"Session report"})[value]}</button>)}<button onClick={replay}>Replay theater</button></nav>
    {tab === "cards" && <div className="village-outcome-grid">{outcomes.map(outcome => <article key={outcome.id}>
      <h3>{outcome.id} · {outcome.label}</h3><p>{outcome.location}</p><p>{outcome.complete ? "Recorded outcome" : "Incomplete history"} · Quarter {outcome.quarter}</p>
      <dl><dt>Balance</dt><dd>{display(outcome.cash)}</dd><dt>Status</dt><dd>{outcome.status ?? "Not recorded"}</dd>
        <dt>Happiness / Health / Relationships / Career</dt><dd>{outcome.stats ? [outcome.stats.happiness,outcome.stats.health,outcome.stats.relationships,outcome.stats.career].map(display).join(" / ") : "Not recorded"}</dd></dl>
      <small>{outcome.source ?? "No final END record"}</small><button onClick={() => {setDetail(null);setTab("tree");}}>Explore recorded quarters</button>
    </article>)}</div>}
    {tab === "comparison" && <div className="village-table-scroll"><table><caption>Playback and stored final outcomes</caption><thead><tr><th>Life</th><th>Recorded balance</th><th>Stored balance</th><th>Recorded stats H / HP / R / C</th><th>Reconciliation</th></tr></thead><tbody>{outcomes.map(outcome => {
      const saved = stored?.outcomes.find(row => row.timelineId === outcome.id);
      return <tr key={outcome.id}><th>{outcome.id} · {outcome.label}</th><td>{display(outcome.cash)}</td><td>{display(saved?.finalSavings)}</td><td>{outcome.stats ? Object.values(outcome.stats).map(display).join(" / ") : "Not recorded"}</td><td>{demo ? "Recorded demo" : compareStored(outcome,saved)}</td></tr>;
    })}</tbody></table></div>}
    {tab === "tree" && <><p>Select a quarter to read its recorded diary and values.</p>{outcomes.map(outcome => <section key={outcome.id} className="village-quarter-branch"><h3>{outcome.id} · {outcome.label}</h3><div>{quarterCheckpoints(journal,outcome.id,cursor).map(checkpoint =>
      <button key={checkpoint.index} aria-label={`${outcome.id} quarter ${checkpoint.quarter}`} aria-pressed={detail?.id === outcome.id && detail.index === checkpoint.index} onClick={() => setDetail({id:outcome.id,index:checkpoint.index})}>Q{checkpoint.quarter}</button>)}</div></section>)}
      {inspection && <article className="village-quarter-detail"><h3>{detail!.id} · Recorded quarter</h3><p>{inspection.diary ?? "Diary not recorded"}</p><dl>{inspection.fields.map(field => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}<small>{field.source}</small></dd></div>)}</dl></article>}</>}
    {tab === "report" && <><p role="status">{message}</p>{!demo && <button onClick={() => setAttempt(value => value+1)}>Refresh stored report</button>}
      {stored?.report && <article className="village-stored-report"><h3>Executive reflection</h3><p>{stored.report.executiveReflection}</p><h3>Path A</h3><p>{stored.report.pathAOverallSummary}</p><h3>Path B</h3><p>{stored.report.pathBOverallSummary}</p>
        {stored.report.rankedFutures.map(future => <section key={future.timelineId}><h3>{future.timelineId} · {future.headline}</h3><p>{future.tradeoffSummary}</p></section>)}
        {stored.report.pivotalDivergences.map((point,index) => <section key={index}><h3>Month {point.month} · {point.title}</h3><p>{point.description}</p><p>{point.counterfactualComparison}</p></section>)}
        {stored.report.regretHotspots.map((point,index) => <section key={index}><h3>{point.category}</h3><p>{point.insight}</p><p>{point.mitigationAdvice}</p></section>)}</article>}</>}
  </section>;
}
