import { useRef } from "react";

import { useAutoplay } from "@/demo/landing/use-autoplay";

export function ShimmerText({ text }: { text: string }) {
  const label = useRef<HTMLSpanElement>(null);
  const { autoplay } = useAutoplay(label);

  return (
    <span ref={label} className="relative inline-block">
      {text}
      {autoplay && <span aria-hidden="true" data-text={text} className="shimmer-window" />}
    </span>
  );
}
