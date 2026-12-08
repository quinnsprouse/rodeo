import { useState, useSyncExternalStore, type RefObject } from "react";

import { noSubscription } from "@/lib/no-subscription";

function createOnScreen(ref: RefObject<Element | null>) {
  let onScreen = true;

  function subscribe(onChange: () => void) {
    const node = ref.current;
    if (!node) return noSubscription();
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      onChange();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }

  return { subscribe, getSnapshot: () => onScreen };
}

function onScreenOnServer() {
  return true;
}

export function useOnScreen(ref: RefObject<Element | null>) {
  const [screen] = useState(() => createOnScreen(ref));
  return useSyncExternalStore(screen.subscribe, screen.getSnapshot, onScreenOnServer);
}
