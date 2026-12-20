import { useMemo, useSyncExternalStore } from "react";
import type { Overview } from "./api";
import { heartbeatState, interpret, sampleQuality } from "./model";

// Anchor elapsed time to the last successful server response. The dashboard
// observes only quality transitions. Visible clocks subscribe to each second.
function createClock(serverTime: number, updatedAt: number) {
  const listeners = new Set<() => void>();
  let timer: number;
  const read = () => serverTime + Math.max(0, Math.floor((Date.now() - updatedAt) / 1000)) * 1000;
  let now = read();
  const tick = () => {
    now = read();
    listeners.forEach((fn) => fn());
  };
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    if (listeners.size === 1 && updatedAt) {
      timer = window.setInterval(tick, 1000);
      document.addEventListener("visibilitychange", tick);
    }
    return () => {
      listeners.delete(fn);
      if (!listeners.size) {
        window.clearInterval(timer);
        document.removeEventListener("visibilitychange", tick);
      }
    };
  };
  return { subscribe, now: () => now };
}
export type Clock = ReturnType<typeof createClock>;

export function useSnapshot(d: Overview | undefined, updatedAt: number, cached: boolean) {
  const serverTime = d ? Date.parse(d.server_time) : 0;
  const clock = useMemo(() => createClock(serverTime, updatedAt), [serverTime, updatedAt]);
  const quality = useSyncExternalStore(clock.subscribe, () => sampleQuality(d, clock.now()));
  const heartbeat = useSyncExternalStore(clock.subscribe, () => heartbeatState(d, clock.now()));
  const state = useMemo(() => d && interpret(d, quality, heartbeat, cached), [d, quality, heartbeat, cached]);
  return { state, clock };
}
