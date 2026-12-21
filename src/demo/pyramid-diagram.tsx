import type { ComponentType, Ref } from "react";

import type { StickerProps } from "@/components/stickers/frame";
import {
  BrowserTestsSticker,
  CodebaseSticker,
  HumanReviewSticker,
  ProseSticker,
  StaticAnalysisSticker,
} from "@/demo/stickers/topics";
import { useBeats } from "@/demo/use-beats";
import { useHoveredData } from "@/demo/use-hovered-data";
import type { Playback } from "@/hooks/use-play-on-view";
import { cn } from "@/lib/utils";

const pyramidWidth = 320;
const viewBox = `0 0 ${pyramidWidth} 319`;

const pyramidLayers: {
  name: string;
  detail: string;
  shape: string;
  fill: string;
  Sticker: ComponentType<StickerProps>;
}[] = [
  {
    name: "Codebase",
    detail: "One-way imports and shared UI.",
    shape:
      "M16.25 0 H303.75 A9 9 0 0 1 311.87 12.88 L296.11 45.88 A9 9 0 0 1 287.99 51 H32.01 A9 9 0 0 1 23.89 45.88 L8.13 12.88 A9 9 0 0 1 16.25 0 Z",
    fill: "fill-primary",
    Sticker: CodebaseSticker,
  },
  {
    name: "Static analysis",
    detail: "Catch mistakes on each edit.",
    shape:
      "M48.25 67 H271.75 A9 9 0 0 1 279.87 79.88 L264.11 112.88 A9 9 0 0 1 255.99 118 H64.01 A9 9 0 0 1 55.89 112.88 L40.13 79.88 A9 9 0 0 1 48.25 67 Z",
    fill: "fill-primary/75",
    Sticker: StaticAnalysisSticker,
  },
  {
    name: "Verification",
    detail: "Replay the steps in a browser.",
    shape:
      "M80.25 134 H239.75 A9 9 0 0 1 247.87 146.88 L232.11 179.88 A9 9 0 0 1 223.99 185 H96.01 A9 9 0 0 1 87.89 179.88 L72.13 146.88 A9 9 0 0 1 80.25 134 Z",
    fill: "fill-primary/50",
    Sticker: BrowserTestsSticker,
  },
  {
    name: "Prose",
    detail: "Tell the agent what to show.",
    shape:
      "M112.25 201 H207.75 A9 9 0 0 1 215.87 213.88 L200.11 246.88 A9 9 0 0 1 191.99 252 H128.01 A9 9 0 0 1 119.89 246.88 L104.13 213.88 A9 9 0 0 1 112.25 201 Z",
    fill: "fill-primary/25",
    Sticker: ProseSticker,
  },
  {
    name: "Human review",
    detail: "Decide if the change feels right.",
    shape:
      "M144.25 268 H175.75 A9 9 0 0 1 183.87 280.88 L168.12 313.88 A9 9 0 0 1 151.88 313.88 L136.13 280.88 A9 9 0 0 1 144.25 268 Z",
    fill: "fill-neutral-4",
    Sticker: HumanReviewSticker,
  },
];

const layerSteps = ["delay-0", "delay-90", "delay-180", "delay-270", "delay-360"];
const entranceDuration = 700;
const entranceBeats = [entranceDuration];

type Entrance = "waiting" | "entering" | "settled";

function useEntrance(playback: Playback): Entrance {
  const finished = useBeats(entranceBeats, playback) >= 0;

  if (playback === "waiting") return "waiting";
  return finished ? "settled" : "entering";
}

const focusMotion =
  "motion-safe:transition motion-safe:duration-(--motion-large-duration) motion-safe:ease-(--motion-large-easing)";

const sizes = {
  full: {
    root: "flex flex-col items-center gap-xl sm:flex-row sm:items-start lg:gap-xxl",
    pyramid: "w-full max-w-[320px] lg:max-w-[416px]",
    list: "gap-m lg:gap-[20.8px]",
    row: "sm:h-[51px] lg:h-[66.3px]",
    sticker: "size-9 lg:size-11",
    name: "font-medium",
    detail: "text-s",
  },
  compact: {
    root: "flex flex-col items-center gap-l sm:flex-row sm:items-start sm:justify-center",
    pyramid: "w-[224px]",
    list: "gap-s sm:gap-[11.2px]",
    row: "sm:h-[35.7px]",
    sticker: "size-8",
    name: "text-s font-medium",
    detail: "text-xs",
  },
};

function entranceStyle(entrance: Entrance, index: number, hidden: string) {
  if (entrance === "waiting") return hidden;
  return entrance === "entering" ? layerSteps[index] : undefined;
}

function Sheen() {
  return (
    <svg
      viewBox={viewBox}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-background dark:text-foreground"
    >
      <defs>
        <clipPath id="pyramid-sheen-clip">
          {pyramidLayers.map((layer) => (
            <path key={layer.name} d={layer.shape} />
          ))}
        </clipPath>
        <linearGradient id="pyramid-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity={0} />
          <stop offset="0.5" stopColor="currentColor" stopOpacity={0.5} />
          <stop offset="1" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      <g clipPath="url(#pyramid-sheen-clip)">
        <rect
          width={pyramidWidth}
          height="100"
          fill="url(#pyramid-sheen)"
          className="sheen-sweep"
        />
      </g>
    </svg>
  );
}

export function PyramidDiagram({
  ref,
  size,
  playback,
  sheen = false,
  className,
}: {
  ref?: Ref<HTMLDivElement> | undefined;
  size: keyof typeof sizes;
  playback: Playback;
  sheen?: boolean;
  className?: string | undefined;
}) {
  const entrance = useEntrance(playback);
  const { hovered: focused, handlers } = useHoveredData("layer", { keepOnGap: true });
  const style = sizes[size];

  return (
    <div ref={ref} {...handlers} className={cn(style.root, className)}>
      <div className={cn("relative shrink-0", style.pyramid)}>
        <svg viewBox={viewBox} aria-hidden="true" className="w-full">
          {pyramidLayers.map((layer, index) => (
            <path
              key={layer.name}
              d={layer.shape}
              data-layer={layer.name}
              className={cn(
                layer.fill,
                "origin-center transform-fill",
                focusMotion,
                focused && (focused === layer.name ? "scale-103" : "opacity-30 blur-xs"),
                entranceStyle(entrance, index, "-translate-y-2 scale-95 opacity-0 blur-xs"),
              )}
            />
          ))}
        </svg>
        {sheen && playback === "playing" && entrance === "settled" && <Sheen />}
      </div>

      <ol className={cn("flex flex-col", style.list)}>
        {pyramidLayers.map(({ name, detail, Sticker }, index) => (
          <li
            key={name}
            data-layer={name}
            className={cn(
              "flex items-center gap-s",
              style.row,
              focusMotion,
              focused && focused !== name && "opacity-40",
              entranceStyle(entrance, index, "translate-y-1.5 opacity-0 blur-xs"),
            )}
          >
            <Sticker
              className={cn(style.sticker, focusMotion, focused === name && "scale-110 -rotate-6")}
            />
            <div>
              <p className={cn("text-foreground", style.name)}>{name}</p>
              <p className={cn("text-pretty text-muted-foreground", style.detail)}>{detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
