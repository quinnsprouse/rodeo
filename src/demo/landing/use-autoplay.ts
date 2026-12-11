import { useState, useSyncExternalStore, type RefObject } from "react";

import { useMotionPaused } from "@/demo/landing/use-motion-paused";
import { usePageVisible } from "@/demo/landing/use-page-visible";
import { useThemeRevealing } from "@/demo/landing/use-theme-revealing";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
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

export function useAutoplay(ref: RefObject<Element | null>) {
  const [screen] = useState(() => createOnScreen(ref));
  const onScreen = useSyncExternalStore(screen.subscribe, screen.getSnapshot, onScreenOnServer);
  const visible = usePageVisible();
  const revealing = useThemeRevealing();
  const paused = useMotionPaused();
  const reducedMotion = usePrefersReducedMotion();
  const autoplay = visible && onScreen && !revealing && !paused && !reducedMotion;
  return { autoplay, reducedMotion };
}
