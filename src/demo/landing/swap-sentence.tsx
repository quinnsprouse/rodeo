import { ClientOnly } from "@tanstack/react-router";
import { Button as ChipButton } from "@ui-sdk/react/button";
import { lazy, Suspense, useId, useRef, useState, useSyncExternalStore } from "react";

import { StaticChipFace, type SwapChoice } from "@/demo/landing/swap-chip-face";
import { useAutoplay } from "@/demo/landing/use-autoplay";
import {
  ClaudeSticker,
  CodexSticker,
  CommentSticker,
  CommitSticker,
  DeadCodeSticker,
  EditSticker,
  OffBrandSticker,
  PushSticker,
} from "@/demo/stickers/swap";
import { excludeFromMarkdown } from "@/lib/page-markdown";

const AnimatedChipFace = lazy(() =>
  import("@/demo/landing/swap-chip-motion").then((mod) => ({ default: mod.AnimatedChipFace })),
);

type Choices = readonly [SwapChoice, ...SwapChoice[]];

const checkpoints: Choices = [
  { word: "edit", Sticker: EditSticker, swing: -1 },
  { word: "commit", Sticker: CommitSticker, swing: 1 },
  { word: "push", Sticker: PushSticker, swing: 1 },
];

const catches: Choices = [
  { word: "stray comments", Sticker: CommentSticker, swing: -1 },
  { word: "dead code", Sticker: DeadCodeSticker, swing: -1 },
  { word: "off-brand colors", Sticker: OffBrandSticker, swing: -1 },
];

const agents: Choices = [
  { word: "Claude Code", Sticker: ClaudeSticker, swing: -1 },
  { word: "Codex", Sticker: CodexSticker, swing: 1 },
];

const slots: readonly Choices[] = [checkpoints, catches, agents];

const firstSwapDelay = 600;
const swapInterval = 1800;

interface SwapState {
  picks: number[];
  next: number;
  moved: boolean;
}

function advance(state: SwapState, slot: number): SwapState {
  return {
    picks: state.picks.map((pick, index) =>
      index === slot ? (pick + 1) % (slots[index]?.length ?? 1) : pick,
    ),
    next: (slot + 1) % slots.length,
    moved: true,
  };
}

function createSwapper() {
  let state: SwapState = { picks: slots.map(() => 0), next: 0, moved: false };
  const listeners = new Set<() => void>();
  let cancelNextSwap: (() => void) | undefined;

  function scheduleNextSwap() {
    const timer = window.setTimeout(
      () => swap(state.next),
      state.moved ? swapInterval : firstSwapDelay,
    );
    cancelNextSwap = () => window.clearTimeout(timer);
  }

  function swap(slot: number) {
    state = advance(state, slot);
    if (cancelNextSwap) {
      cancelNextSwap();
      scheduleNextSwap();
    }
    for (const listener of listeners) listener();
  }

  function watch(onChange: () => void) {
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }

  function play(onChange: () => void) {
    const stopWatching = watch(onChange);
    scheduleNextSwap();
    return () => {
      stopWatching();
      cancelNextSwap?.();
      cancelNextSwap = undefined;
    };
  }

  return { swap, watch, play, getSnapshot: () => state };
}

interface ChipProps {
  choices: Choices;
  pick: number;
  animate: boolean;
  hintId: string;
  onSwap: () => void;
  onHoverChange: (hovered: boolean) => void;
  onFocusChange: (focused: boolean) => void;
}

function Chip({ choices, pick, animate, hintId, onSwap, onHoverChange, onFocusChange }: ChipProps) {
  const choice = choices[pick % choices.length] ?? choices[0];
  return (
    <ChipButton
      onClick={onSwap}
      onPointerEnter={() => onHoverChange(true)}
      onPointerLeave={() => onHoverChange(false)}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      aria-describedby={hintId}
      className="group/chip relative -top-[0.089em] isolate inline-flex h-[1.2em] items-center gap-xxs rounded-l bg-muted pr-xs pl-xxs align-middle transition duration-(--motion-duration) ease-(--motion-easing) select-none hover:bg-neutral-4 active:translate-y-(--motion-press-distance) md:h-[1.34em] md:gap-xs md:pr-m"
    >
      {animate ? (
        <ClientOnly fallback={<StaticChipFace choice={choice} />}>
          <Suspense fallback={<StaticChipFace choice={choice} />}>
            <AnimatedChipFace choices={choices} pick={pick % choices.length} />
          </Suspense>
        </ClientOnly>
      ) : (
        <StaticChipFace choice={choice} />
      )}
    </ChipButton>
  );
}

export function SwapSentence() {
  const [swapper] = useState(createSwapper);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const hintId = useId();
  const sentence = useRef<HTMLParagraphElement>(null);
  const { autoplay, reducedMotion } = useAutoplay(sentence);
  const state = useSyncExternalStore(
    autoplay && !hovered && !focused ? swapper.play : swapper.watch,
    swapper.getSnapshot,
    swapper.getSnapshot,
  );

  const [checkpointChip, catchChip, agentChip] = slots.map((choices, slot) => (
    <Chip
      key={choices[0].word}
      choices={choices}
      pick={state.picks[slot] ?? 0}
      animate={!reducedMotion}
      hintId={hintId}
      onSwap={() => swapper.swap(slot)}
      onHoverChange={setHovered}
      onFocusChange={setFocused}
    />
  ));

  return (
    <>
      <p
        ref={sentence}
        className="text-center text-display font-heavy tracking-xs text-foreground md:text-display-wide"
      >
        <span className="block">
          Checks every <span className="whitespace-nowrap">{checkpointChip},</span>
        </span>{" "}
        <span className="block">
          catches <span className="whitespace-nowrap">{catchChip},</span>
        </span>{" "}
        <span className="block">
          and keeps {agentChip}
          <br className="md:hidden" /> <span className="whitespace-nowrap">on track.</span>
        </span>
      </p>
      <span id={hintId} {...excludeFromMarkdown} className="sr-only">
        Select a highlighted word to see another example.
      </span>
    </>
  );
}
