import { useState, useSyncExternalStore } from "react";

import type { Playback } from "@/hooks/use-play-on-view";
import { noSubscription } from "@/lib/no-subscription";

const beforeFirstBeat = -1;

function createBeatClock(delays: readonly number[]) {
  let beat = beforeFirstBeat;

  function subscribe(onChange: () => void) {
    let timer = 0;
    function waitForNextBeat() {
      const delay = delays[beat + 1];
      if (delay === undefined) return;
      timer = window.setTimeout(() => {
        beat += 1;
        onChange();
        waitForNextBeat();
      }, delay);
    }
    waitForNextBeat();
    return () => window.clearTimeout(timer);
  }

  return { subscribe, getSnapshot: () => beat };
}

function beatOnServer() {
  return beforeFirstBeat;
}

export function useBeats(delays: readonly number[], playback: Playback) {
  const [clock] = useState(() => createBeatClock(delays));
  const beat = useSyncExternalStore(
    playback === "playing" ? clock.subscribe : noSubscription,
    clock.getSnapshot,
    beatOnServer,
  );

  if (playback === "static") return delays.length - 1;
  if (playback === "waiting") return beforeFirstBeat;
  return beat;
}
