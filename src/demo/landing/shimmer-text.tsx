import { useMotionPaused } from "@/demo/landing/use-motion-paused";
import { cn } from "@/lib/utils";

export function ShimmerText({
  text,
  shimmering = true,
  className,
}: {
  text: string;
  shimmering?: boolean;
  className?: string | undefined;
}) {
  const paused = useMotionPaused();

  return (
    <span className={cn("relative inline-block", className)}>
      {text}
      {shimmering && !paused && (
        <span aria-hidden="true" data-text={text} className="shimmer-window" />
      )}
    </span>
  );
}
