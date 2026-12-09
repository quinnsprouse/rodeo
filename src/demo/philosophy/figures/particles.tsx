import { useRef } from "react";

import { createCoinShow } from "@/demo/philosophy/figures/coin-show";

type CoinShow = ReturnType<typeof createCoinShow>;

export function CoinSpills({ spilled }: { spilled: number }) {
  const show = useRef<CoinShow | null>(null);

  function spill(canvas: HTMLCanvasElement | null) {
    if (!canvas) return;
    const started = show.current ?? createCoinShow(canvas);
    show.current = started;
    started.spill(spilled);
  }

  return (
    <div className="pointer-events-none absolute -inset-x-10 -top-24 -bottom-28">
      <canvas ref={spill} aria-hidden="true" className="size-full" />
    </div>
  );
}
