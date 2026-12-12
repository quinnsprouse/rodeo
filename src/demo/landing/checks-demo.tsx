import { ArrowUp02Icon, Loading03Icon, PlusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useRef, useState } from "react";

import { Icon } from "@/components/icon";
import { BullSticker } from "@/components/stickers/bull";
import { activeRowFollower } from "@/demo/follow-active-row";
import { FileChange } from "@/demo/landing/checks-file-change";
import { scenarios, type Scenario } from "@/demo/landing/checks-scenarios";
import { ShimmerText } from "@/demo/landing/shimmer-text";
import { StatusPill } from "@/demo/landing/status-pill";
import { useMotionPaused } from "@/demo/landing/use-motion-paused";
import { concealed, iconOut, iconSwap, reveal } from "@/demo/motion-classes";
import { useBeats } from "@/demo/use-beats";
import { usePlayOnView, type Playback } from "@/hooks/use-play-on-view";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { excludeFromMarkdown } from "@/lib/page-markdown";
import { cn } from "@/lib/utils";

function playbackFor(still: boolean, switched: boolean, entrance: Playback): Playback {
  if (still) return "static";
  return switched ? "playing" : entrance;
}

export function ChecksDemo({ className }: { className?: string }) {
  const reducedMotion = usePrefersReducedMotion();
  const paused = useMotionPaused();
  const windowRef = useRef<HTMLDivElement>(null);
  const entrance = usePlayOnView(windowRef);
  const [switched, setSwitched] = useState(false);
  const playback = playbackFor(reducedMotion || paused, switched, entrance);

  return (
    <Tabs
      defaultValue={scenarios[0]?.value}
      onValueChange={() => setSwitched(true)}
      className={cn("flex flex-col items-center gap-l", className)}
    >
      <div
        ref={windowRef}
        className="w-full overflow-hidden rounded-l bg-background ring ring-border dark:ring-neutral-4"
      >
        <div className="relative flex items-center gap-xs bg-card px-m py-s divider-b">
          <span className="size-2.5 rounded-full bg-neutral-4" />
          <span className="size-2.5 rounded-full bg-neutral-4" />
          <span className="size-2.5 rounded-full bg-neutral-4" />
          <span className="absolute inset-x-0 text-center text-xs text-muted-foreground">
            my-app — Claude Code
          </span>
        </div>
        {scenarios.map((scenario) => (
          <TabsPanel
            key={scenario.value}
            value={scenario.value}
            className="grid data-ending-style:hidden lg:min-h-120 lg:grid-cols-[18rem_1fr]"
          >
            <ScenarioPanel scenario={scenario} playback={playback} />
          </TabsPanel>
        ))}
      </div>

      <TabsList
        aria-label="When Rodeo checks"
        {...excludeFromMarkdown}
        className="relative -mx-xs flex rounded-full bg-muted p-xxs"
      >
        {scenarios.map((scenario) => (
          <TabsTab
            key={scenario.value}
            value={scenario.value}
            className={cn(
              tabFace,
              "text-muted-foreground transition-colors duration-(--motion-duration) ease-(--motion-easing) hover:text-foreground indicator-unplaced:data-selected:bg-background indicator-unplaced:data-selected:text-foreground indicator-unplaced:data-selected:ring indicator-unplaced:data-selected:ring-border",
            )}
          >
            <TabLabel scenario={scenario} />
          </TabsTab>
        ))}
        <TabsIndicator
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 indicator-unplaced:invisible"
        >
          <span className="absolute inset-0 bg-border clip-to-active-tab clip-outset-border" />
          <span className="absolute inset-0 flex bg-background p-xxs text-foreground clip-to-active-tab">
            {scenarios.map((scenario) => (
              <span key={scenario.value} className={tabFace}>
                <TabLabel scenario={scenario} />
              </span>
            ))}
          </span>
        </TabsIndicator>
      </TabsList>
    </Tabs>
  );
}

const tabFace = "flex h-9 items-center rounded-full px-s text-s font-medium sm:px-m";

function TabLabel({ scenario }: { scenario: Scenario }) {
  if (!scenario.shortLabel) return scenario.label;
  return (
    <>
      <span data-agent-hidden className="xs:hidden">
        {scenario.shortLabel}
      </span>
      <span className="max-xs:hidden">{scenario.label}</span>
    </>
  );
}

const leadIn = 150;
const hold = { prompt: 300, step: 380, caught: 850, fix: 500 };

function storyline(scenario: Scenario) {
  const caught = 1 + scenario.stepsBefore.length;
  const fix = caught + 1;
  const result = fix + scenario.stepsAfter.length;
  const delays = [
    leadIn,
    hold.prompt,
    ...scenario.stepsBefore.map(() => hold.step),
    hold.caught,
    ...scenario.stepsAfter.map(() => hold.fix),
  ];
  return { caught, fix, result, delays };
}

type Storyline = ReturnType<typeof storyline>;
type StepState = "hidden" | "working" | "done";

function isWorking(story: Storyline, beat: number) {
  const before = beat >= 1 && beat < story.caught;
  const after = beat >= story.fix && beat < story.result;
  return before || after;
}

function stepState(index: number, beat: number): StepState {
  if (beat < index) return "hidden";
  return beat === index ? "working" : "done";
}

function ScenarioPanel({ scenario, playback }: { scenario: Scenario; playback: Playback }) {
  const story = storyline(scenario);
  const beat = useBeats(story.delays, playback);

  return (
    <>
      <Conversation scenario={scenario} story={story} beat={beat} />
      <FileChange scenario={scenario} shown={beat >= story.fix} finished={beat >= story.result} />
    </>
  );
}

function Conversation({
  scenario,
  story,
  beat,
}: {
  scenario: Scenario;
  story: Storyline;
  beat: number;
}) {
  const working = isWorking(story, beat);
  const followWorkingStep = activeRowFollower(working ? beat : undefined, "data-step");

  return (
    <div className="flex flex-col gap-m p-m lg:divider-r">
      <p
        className={cn(
          "rounded-l bg-muted px-s py-s text-s text-foreground",
          reveal,
          beat < 0 && "translate-y-3 scale-97 opacity-0 blur-xs",
        )}
      >
        {scenario.prompt}
      </p>
      <ul ref={followWorkingStep} className="relative isolate flex flex-col gap-xs text-s">
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 -z-10 follow-active-row rounded-m bg-muted",
            !working && "opacity-0",
          )}
        />
        {scenario.stepsBefore.map((step, index) => (
          <Step key={step} index={index + 1} text={step} state={stepState(index + 1, beat)} />
        ))}
        <CaughtCard caught={scenario.caught} shown={beat >= story.caught} />
        {scenario.stepsAfter.map((step, index) => (
          <Step
            key={step}
            index={story.fix + index}
            text={step}
            state={stepState(story.fix + index, beat)}
          />
        ))}
        <Step
          index={story.result}
          text={scenario.result}
          state={beat >= story.result ? "done" : "hidden"}
          final
        />
      </ul>
      <StatusPill
        status={scenario.status}
        shown={beat >= story.result}
        className="self-center lg:hidden"
      />
      <Composer working={beat >= 0 && beat < story.result} />
    </div>
  );
}

function Step({
  index,
  text,
  state,
  final = false,
}: {
  index: number;
  text: string;
  state: StepState;
  final?: boolean;
}) {
  const working = state === "working";
  return (
    <li
      data-step={index}
      className={cn("flex gap-xs px-xs", reveal, state === "hidden" && concealed)}
    >
      <span aria-hidden="true" className="relative mt-0.5 size-4 shrink-0">
        <Icon
          icon={Loading03Icon}
          className={cn(
            "absolute inset-0 size-4 text-primary",
            working && "animate-spin",
            iconSwap,
            !working && iconOut,
          )}
        />
        <Icon
          icon={Tick02Icon}
          className={cn(
            "absolute inset-0 size-4 text-muted-foreground",
            iconSwap,
            working && iconOut,
          )}
        />
      </span>
      {working ? (
        <span className="text-muted-foreground">
          <ShimmerText text={text} />
        </span>
      ) : (
        <span className={final ? "text-foreground" : "text-muted-foreground"}>{text}</span>
      )}
    </li>
  );
}

function CaughtCard({ caught, shown }: { caught: Scenario["caught"]; shown: boolean }) {
  return (
    <li
      className={cn(
        "flex gap-xs rounded-m bg-destructive/10 px-xs py-xs ring ring-destructive/30",
        reveal,
        !shown && concealed,
      )}
    >
      <BullSticker
        className={cn(
          "-my-0.5 -ml-0.5 size-6 delay-150",
          reveal,
          !shown && "scale-150 -rotate-12 opacity-0",
        )}
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium break-words text-foreground">
          {caught.title}
          <span className="sr-only">. </span>
        </span>
        <span className="text-muted-foreground">{caught.detail}</span>
      </span>
    </li>
  );
}

function Composer({ working }: { working: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="mt-auto flex flex-col gap-s rounded-l p-s text-s text-muted-foreground ring ring-border max-lg:hidden dark:ring-neutral-4"
    >
      Ask for a change…
      <span className="flex items-center justify-between">
        <Icon icon={PlusSignIcon} className="size-4" />
        <span className="relative flex size-6 items-center justify-center rounded-full bg-muted">
          <Icon icon={ArrowUp02Icon} className={cn("size-3.5", iconSwap, working && iconOut)} />
          <span
            className={cn("absolute size-2 rounded-xs bg-current", iconSwap, !working && iconOut)}
          />
        </span>
      </span>
    </div>
  );
}
