import { ArrowDown01Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/icon";
import { pyramidSectionId } from "@/demo/landing/pyramid-section";
import { useMotionPaused } from "@/demo/landing/use-motion-paused";
import { useScrolledPast } from "@/demo/landing/use-scrolled-past";
import { excludeFromMarkdown } from "@/lib/page-markdown";
import { cn } from "@/lib/utils";

export function ScrollHint() {
  const scrolled = useScrolledPast(24);
  const paused = useMotionPaused();

  return (
    <a
      href={`#${pyramidSectionId}`}
      aria-label="Scroll to how Rodeo works"
      {...excludeFromMarkdown}
      className={cn(
        "mx-auto mb-m flex flex-col items-center gap-xxs px-m py-xs text-s text-muted-foreground transition duration-(--motion-duration) ease-(--motion-easing) hover:text-foreground",
        scrolled && "invisible opacity-0",
      )}
    >
      Scroll
      <Icon
        icon={ArrowDown01Icon}
        className={cn("size-4", !scrolled && !paused && "motion-safe:animate-nudge")}
        aria-hidden="true"
      />
    </a>
  );
}
