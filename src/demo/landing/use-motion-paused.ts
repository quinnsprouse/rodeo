import { useSyncExternalStore } from "react";

let paused = false;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function getSnapshot() {
  return paused;
}

function getServerSnapshot() {
  return false;
}

export function setMotionPaused(next: boolean) {
  paused = next;
  for (const notify of listeners) notify();
}

export function useMotionPaused() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
