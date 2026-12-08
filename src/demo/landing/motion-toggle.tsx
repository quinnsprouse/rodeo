import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { setMotionPaused, useMotionPaused } from "@/demo/landing/use-motion-paused";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { excludeFromMarkdown } from "@/lib/page-markdown";
import { cn } from "@/lib/utils";

export function MotionToggle({ className }: { className?: string }) {
  const paused = useMotionPaused();
  const reducedMotion = usePrefersReducedMotion();
  if (reducedMotion) return null;

  return (
    <Button
      variant="quiet"
      size="icon"
      onClick={() => setMotionPaused(!paused)}
      aria-label={paused ? "Play animations" : "Pause animations"}
      {...excludeFromMarkdown}
      className={cn("size-10 noscript:hidden", className)}
    >
      <Icon icon={paused ? PlayIcon : PauseIcon} className="size-5" />
    </Button>
  );
}
