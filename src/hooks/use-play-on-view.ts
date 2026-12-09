import { useState, useSyncExternalStore, type RefObject } from "react";

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { noSubscription } from "@/lib/no-subscription";

export type Playback = "static" | "waiting" | "playing";

function createPlayOnView(ref: RefObject<Element | null>) {
  let playback: Playback = "static";

  function subscribe(onChange: () => void) {
    const node = ref.current;
    if (!node) return noSubscription();

    let firstReport = true;
    const move = (next: Playback) => {
      playback = next;
      onChange();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (firstReport) {
          firstReport = false;
          if (entry.boundingClientRect.top < window.innerHeight) {
            observer.disconnect();
            return;
          }
          move("waiting");
        }
        if (entry.isIntersecting) {
          move("playing");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -25% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }

  return { subscribe, getSnapshot: () => playback };
}

function staticOnServer(): Playback {
  return "static";
}

export function usePlayOnView(ref: RefObject<Element | null>): Playback {
  const [view] = useState(() => createPlayOnView(ref));
  const enabled = !usePrefersReducedMotion();
  const playback = useSyncExternalStore(
    enabled ? view.subscribe : noSubscription,
    view.getSnapshot,
    staticOnServer,
  );

  return enabled ? playback : "static";
}
