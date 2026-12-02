import type { Inspection } from "@/lib/theater/inspection";

export function EntityInspector({ model, activity, follow, close, inert = false }: {
  model: Inspection; activity: string | null; follow?: () => void; close: () => void; inert?:boolean;
}) {
  return <aside inert={inert} className="village-inspector" aria-label="Entity inspector" onKeyDown={event => { if (event.key === "Escape") close(); }}>
    <button className="village-close" aria-label="Close inspector" onClick={close}>×</button>
    <h2>{model.title}</h2>
    {follow && <button onClick={follow}>Follow character</button>}
    <p>{model.description}</p>
    {activity && <p className="village-activity">Visual activity · {activity}</p>}
    <dl className="village-facts">{model.fields.map(field => <div key={field.label}>
      <dt>{field.label}</dt><dd>{field.value}{field.source && <small>{field.source}</small>}</dd>
    </div>)}</dl>
    {model.diary && <section><h3>Recorded diary</h3><blockquote>{model.diary}</blockquote></section>}
    <section><h3>Recorded evidence</h3>{model.history.length ? <ol className="village-evidence">{model.history.map(item =>
      <li key={item.index}><small>{item.source}</small><p>{item.summary}</p></li>)}</ol> : <p>No activity recorded at this playback position.</p>}</section>
  </aside>;
}
