import { z } from "zod";
import { OrderedSceneBuffer } from "@/lib/theater/orderedSceneBuffer";

const operation = z.object({
  id: z.string().min(1), line: z.string(), storyId: z.string(),
  quarter: z.number().int().min(0).max(20), idx: z.number().int(),
  quarterSize: z.number().int().min(1).max(100).optional(),
});
const batch = z.object({
  cursor: z.string().nullable().optional(), lines: z.array(z.string()),
  operations: z.array(operation).optional(),
});

export function subscribeSceneStream(sessionId: string, streamUrl: string | undefined,
  buffer: OrderedSceneBuffer, changed: () => void, connection: (disconnected: boolean) => void) {
  let cursor = "";
  let source: EventSource;
  let retry: ReturnType<typeof setTimeout>;
  let stopped = false;
  const refresh = () => {
    changed();
    if (buffer.journal.moments.at(-1)?.state.isFinished) source.close();
  };
  const connect = () => {
    if (stopped) return;
    const url = new URL(streamUrl ?? `/api/simulate/stream/${sessionId}`, window.location.href);
    url.searchParams.set("playback", "ordered");
    if (cursor) url.searchParams.set("after", cursor);
    const current = new EventSource(url);
    source = current;
    const active = () => !stopped && source === current;
    current.onopen = () => { if (active()) connection(false); };
    current.addEventListener("scene", (event) => {
      if (!active()) return;
      let value: unknown;
      try { value = JSON.parse(event.data); } catch { return; }
      const result = batch.safeParse(value);
      if (!result.success) return;
      const payload = result.data;
      if (payload.operations?.length) buffer.ingest(payload.operations);
      else buffer.ingestLines(payload.lines);
      cursor = payload.cursor ?? cursor;
      refresh();
    });
    current.addEventListener("quarter_step", (event) => {
      if (!active()) return;
      try { buffer.record(JSON.parse(event.data), sessionId); refresh(); } catch { /* Keep waiting for valid persisted data. */ }
    });
    current.addEventListener("scene_history", (event) => {
      if (!active()) return;
      let status: string | undefined;
      try {
        const value = JSON.parse(event.data);
        if (typeof value.status === "string") status = value.status;
      } catch { return; }
      buffer.restoreHistory(status);
      refresh();
    });
    current.onerror = () => {
      if (!active()) return;
      current.close();
      if (buffer.journal.moments.at(-1)?.state.isFinished) return;
      connection(true);
      retry = setTimeout(connect, 1500);
    };
  };
  connect();
  return () => { stopped = true; clearTimeout(retry); source.close(); };
}
