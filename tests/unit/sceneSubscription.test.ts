import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribeSceneStream } from "@/lib/scene/subscribeSceneStream";
import { OrderedSceneBuffer } from "@/lib/theater/orderedSceneBuffer";
import { quarterRecording } from "@/lib/theater/quarterRecording";

class TestSource {
  static instances: TestSource[] = [];
  listeners = new Map<string, (event: { data: string }) => void>();
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(readonly url: URL) { TestSource.instances.push(this); }
  addEventListener(name: string, listener: (event: { data: string }) => void) { this.listeners.set(name,listener); }
  close() { this.closed = true; }
  emit(name: string, payload: unknown) { this.listeners.get(name)?.({ data: JSON.stringify(payload) }); }
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); TestSource.instances = []; });

describe("scene subscription", () => {
  it("resumes after a disconnect, deduplicates overlap and completes without simulation writes", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { location: { href:"http://localhost:3000/" } });
    vi.stubGlobal("EventSource", TestSource);
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const buffer = new OrderedSceneBuffer(), changed = vi.fn(), connection = vi.fn();
    const dispose = subscribeSceneStream("resume", undefined, buffer, changed, connection);
    const first = TestSource.instances[0];
    first.emit("scene", { cursor:"one", lines:['@* BOOT sess=resume stories=1 quarters=1', ...quarterRecording.slice(0,3)] });
    first.emit("scene_history", {});
    expect(buffer.waitingFor).toBe("S1 Q1");
    first.onerror?.();
    expect(first.closed).toBe(true);
    expect(connection).toHaveBeenCalledWith(true);
    vi.advanceTimersByTime(1500);
    const second = TestSource.instances[1];
    expect(second.url.searchParams.get("after")).toBe("one");
    expect(second.url.searchParams.get("playback")).toBe("ordered");
    second.onopen?.();
    first.onerror?.();
    expect(second.closed).toBe(false);
    second.emit("scene", { cursor:"two", lines:[...quarterRecording, '@S1 END cash=32897 st=thriving', '@* FINISH'] });
    expect(buffer.journal.moments.filter(m => m.event?.verb === "CALC")).toHaveLength(1);
    expect(buffer.journal.moments.at(-1)?.state.isFinished).toBe(true);
    expect(second.closed).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    dispose(); vi.advanceTimersByTime(5000);
    expect(TestSource.instances).toHaveLength(2);
  });
  it("does not advance a cursor after malformed payloads and cancels a pending reconnect on disposal", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { location: { href:"http://localhost:3000/" } });
    vi.stubGlobal("EventSource", TestSource);
    const buffer = new OrderedSceneBuffer();
    const dispose = subscribeSceneStream("resume", undefined, buffer, vi.fn(), vi.fn());
    const first = TestSource.instances[0];
    first.emit("scene", { cursor:"invalid", lines:[null] });
    first.onerror?.();
    vi.advanceTimersByTime(1500);
    const second = TestSource.instances[1];
    expect(second.url.searchParams.has("after")).toBe(false);
    second.onerror?.();
    dispose(); vi.advanceTimersByTime(5000);
    expect(TestSource.instances).toHaveLength(2);
  });
});
