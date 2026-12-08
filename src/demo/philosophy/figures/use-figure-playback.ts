import { useState, useSyncExternalStore, type RefObject } from "react";

import type { Playback } from "@/hooks/use-play-on-view";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { noSubscription } from "@/lib/no-subscription";

type Stage = "undecided" | "settled" | "waiting" | "cued" | "playing";

const playbackAt: Record<Stage, Playback> = {
  undecided: "static",
  settled: "static",
  waiting: "waiting",
  cued: "waiting",
  playing: "playing",
};

const playLine = 2 / 3;
const pastThePlayLine = { rootMargin: `0px 0px -${(1 - playLine) * 100}% 0px` };
const whollyOnScreen = { threshold: 1 };

function reached({ boundingClientRect: { top, bottom } }: IntersectionObserverEntry) {
  const pastTheLine = bottom > 0 && top <= window.innerHeight * playLine;
  const allOnScreen = top >= 0 && bottom <= window.innerHeight;
  return pastTheLine || allOnScreen;
}

function heldSinceFirstPaint(card: Element) {
  const content = card.firstElementChild;
  return content !== null && getComputedStyle(content).visibility === "hidden";
}

function stageOnLoad(entry: IntersectionObserverEntry): Stage {
  const { top, bottom } = entry.boundingClientRect;
  const scrolledPast = bottom <= 0;
  const alreadyPainted = top < window.innerHeight && !heldSinceFirstPaint(entry.target);
  if (scrolledPast || alreadyPainted) return "settled";
  return reached(entry) ? "cued" : "waiting";
}

function nextStage(stage: Stage, entry: IntersectionObserverEntry): Stage {
  if (stage === "undecided") return stageOnLoad(entry);
  return stage === "waiting" && reached(entry) ? "playing" : stage;
}

function createFigurePlayback(card: RefObject<Element | null>) {
  let stage: Stage = "undecided";

  function subscribe(onChange: () => void) {
    const node = card.current;
    if (!node) return noSubscription();

    let latest: Stage = "undecided";
    let frame = 0;
    const move = (next: Stage) => {
      stage = next;
      onChange();
    };
    // why: A store update renders before the browser paints, so one frame would start playing
    // before Chrome ever drew the waiting state. The second frame comes after that paint.
    const playOncePainted = () => {
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => move("playing"));
      });
    };
    const stopWatching = () => {
      for (const observer of observers) observer.disconnect();
    };
    const report: IntersectionObserverCallback = ([entry]) => {
      if (!entry) return;
      const next = nextStage(latest, entry);
      if (next === latest) return;
      latest = next;
      move(next);
      if (next !== "waiting") stopWatching();
      if (next === "cued") playOncePainted();
    };
    const observers = [
      new IntersectionObserver(report, pastThePlayLine),
      new IntersectionObserver(report, whollyOnScreen),
    ];
    for (const observer of observers) observer.observe(node);
    if (stage === "cued") playOncePainted();

    return () => {
      stopWatching();
      window.cancelAnimationFrame(frame);
    };
  }

  return { subscribe, getSnapshot: () => stage };
}

function undecidedOnServer(): Stage {
  return "undecided";
}

export function useFigurePlayback(card: RefObject<Element | null>) {
  const [figure] = useState(() => createFigurePlayback(card));
  const enabled = !usePrefersReducedMotion();
  const stage = useSyncExternalStore(
    enabled ? figure.subscribe : noSubscription,
    figure.getSnapshot,
    undecidedOnServer,
  );

  return {
    playback: enabled ? playbackAt[stage] : "static",
    held: enabled && stage === "undecided",
  };
}
