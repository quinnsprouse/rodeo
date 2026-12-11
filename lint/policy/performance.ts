import { type Probe, type PolicyTopic, type RejectedProbe } from "./probe";

const rejected: RejectedProbe[] = [
  {
    name: "a loader that waits for one request before it starts the next",
    rule: "react-doctor(tanstack-start-loader-parallel-fetch)",
    source: `import { createFileRoute } from "@tanstack/react-router";
declare function getUser(): Promise<{ name: string }>;
declare function getStats(): Promise<{ total: number }>;
export const Route = createFileRoute("/")({
  loader: async () => {
    const user = await getUser();
    const stats = await getStats();
    return { user, stats };
  },
});`,
  },
  {
    name: "initial state computed again on every render",
    rule: "react-doctor(rerender-lazy-state-init)",
    source: `import { useState } from "react";
declare function buildIndex(): Map<string, number>;
export function Probe() {
  const [index] = useState(buildIndex());
  return <p>{index.size}</p>;
}`,
  },
  {
    name: "a Motion animation of a layout property",
    rule: "react-doctor(no-layout-property-animation)",
    source: `import * as m from "motion/react-m";
export function Probe() { return <m.div animate={{ height: 200 }} />; }`,
  },
  {
    name: "a Web Animation of a layout property",
    rule: "react-doctor(no-layout-property-animation)",
    file: "grow.ts",
    source: `export function grow(node: HTMLElement) {
  return node.animate({ height: ["0px", "100px"] }, 200);
}`,
  },
  {
    name: "a large animated blur",
    rule: "react-doctor(no-large-animated-blur)",
    source: `import * as m from "motion/react-m";
export function Probe() { return <m.div animate={{ filter: "blur(40px)" }} />; }`,
  },
  {
    name: "will-change left on an element for good",
    rule: "react-doctor(no-permanent-will-change)",
    source: `export function Probe() { return <article className="will-change-transform">Ready</article>; }`,
  },
  {
    name: "an animation frame loop that never stops",
    rule: "react-doctor(no-unbounded-animation-frame-loop)",
    file: "tick.ts",
    source: `declare function draw(): void;
export function tick() {
  draw();
  requestAnimationFrame(tick);
}`,
  },
  {
    name: "a style written on every scroll event",
    rule: "react-doctor(no-unthrottled-scroll-mutation)",
    file: "parallax.ts",
    source: `export function parallax(node: HTMLElement) {
  window.addEventListener("scroll", () => {
    node.style.transform = \`translateY(\${window.scrollY / 2}px)\`;
  }, { passive: true });
}`,
  },
  {
    name: "a wheel or touch listener that blocks scrolling",
    rule: "react-doctor(client-passive-event-listeners)",
    file: "watch.ts",
    source: `export function watch(onChange: () => void) {
  window.addEventListener("wheel", onChange);
  return () => window.removeEventListener("wheel", onChange);
}`,
  },
  {
    name: "an image that reserves no space before it loads",
    rule: "react-doctor(no-img-without-dimensions)",
    source: `export function Probe({ src }: { src: string }) { return <img src={src} alt="" />; }`,
  },
  {
    name: "a lazy image that also asks for high priority",
    rule: "react-doctor(no-img-lazy-with-high-fetchpriority)",
    source: `export function Probe({ src }: { src: string }) {
  return <img src={src} alt="" width={640} height={360} loading="lazy" fetchPriority="high" />;
}`,
  },
  {
    name: "a script that blocks the page while it downloads",
    rule: "react-doctor(rendering-script-defer-async)",
    source: `export function Probe() { return <script src="https://js.example.com/v3/" />; }`,
  },
  {
    name: "a deep clone through JSON",
    rule: "react-doctor(no-json-parse-stringify-clone)",
    file: "clone.ts",
    source: `export function clone(value: { id: string }) {
  const copy: unknown = JSON.parse(JSON.stringify(value));
  return copy;
}`,
  },
  {
    name: "a store snapshot that is new on every call",
    rule: "rodeo(no-fresh-store-snapshot)",
    source: `import { useSyncExternalStore } from "react";
declare function subscribe(onChange: () => void): () => void;
export function useViewport() {
  return useSyncExternalStore(subscribe, () => ({ width: window.innerWidth }), () => ({ width: 0 }));
}`,
  },
  {
    name: "a promise created in the render that reads it",
    rule: "rodeo(no-promise-created-in-render)",
    source: `import { use } from "react";
declare function getProfile(): Promise<{ name: string }>;
export function Probe() { return <p>{use(getProfile()).name}</p>; }`,
  },
  {
    name: "a component that subscribes to the whole router state",
    rule: "rodeo(router-state-requires-select)",
    source: `import { useRouterState } from "@tanstack/react-router";
export function Probe() { return <p>{useRouterState().status}</p>; }`,
  },
  {
    name: "the whole icon pack behind a lookup by name",
    rule: "rodeo(no-whole-icon-pack-import)",
    file: "icon-for.ts",
    source: `import * as Icons from "@hugeicons/core-free-icons";
export function iconFor(name: keyof typeof Icons) { return Icons[name]; }`,
  },
  {
    name: "a transition of a layout property",
    rule: "rodeo(no-layout-transition-classes)",
    source: `export function Probe() { return <div className="w-(--progress) transition-[width]" style={{ "--progress": "40%" }} />; }`,
  },
  {
    name: "a :has() variant that restyles every child",
    rule: "rodeo(no-broad-has-variants)",
    source: `export function Probe() { return <ul className="has-[a:hover]:*:opacity-50"><li>Ready</li></ul>; }`,
  },
];

const allowed: Probe[] = [
  {
    name: "requests that start together, with the slow one streamed",
    source: `import { use } from "react";
declare function getUser(): Promise<{ name: string }>;
declare function getStats(): Promise<{ total: number }>;
declare function getFeed(): Promise<string[]>;
export async function loadDashboard() {
  const [user, stats] = await Promise.all([getUser(), getStats()]);
  return { user, stats, feed: getFeed() };
}
export function Feed({ feed }: { feed: Promise<string[]> }) {
  return <p>{use(feed).length}</p>;
}`,
  },
  {
    name: "state, a store, and router state that re-render only for what they read",
    source: `import { useMatches, useRouterState } from "@tanstack/react-router";
import { useState, useSyncExternalStore } from "react";
declare function buildIndex(): Map<string, number>;
type Size = { width: number; height: number };
const sizeOnServer: Size = { width: 0, height: 0 };
function createViewport() {
  let size = sizeOnServer;
  function subscribe(onChange: () => void) {
    const measure = () => {
      size = { width: window.innerWidth, height: window.innerHeight };
      onChange();
    };
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }
  return { subscribe, getSnapshot: () => size };
}
export function Probe() {
  const [index] = useState(() => buildIndex());
  const [viewport] = useState(createViewport);
  const size = useSyncExternalStore(viewport.subscribe, viewport.getSnapshot, () => sizeOnServer);
  const view = useRouterState({ select: (state) => ({ path: state.location.pathname, busy: state.isLoading }) });
  const depth = useMatches({ select: (matches) => matches.length });
  return (
    <p aria-busy={view.busy}>
      {view.path} {index.size} {size.width} {depth}
    </p>
  );
}
export function clone(value: { id: string }): { id: string } {
  return structuredClone(value);
}`,
  },
  {
    name: "motion that stays off the main thread",
    source: `import * as m from "motion/react-m";
export function Probe({ open }: { open: boolean }) {
  return (
    <m.div layout animate={{ x: open ? 8 : 0, opacity: open ? 1 : 0, filter: "blur(2px)" }}>
      <div
        className="origin-left scale-x-(--progress) transition-transform duration-(--motion-duration) ease-(--motion-easing)"
        style={{ "--progress": open ? 1 : 0 }}
      />
      <p className="group-has-[a:hover]:opacity-50 hover:will-change-transform">Ready</p>
    </m.div>
  );
}
export function slide(node: HTMLElement) {
  return node.animate({ transform: ["translateY(8px)", "none"], opacity: [0, 1] }, 200);
}`,
  },
  {
    name: "listeners and a frame loop that leave scrolling to the browser",
    file: "listeners.ts",
    source: `declare function draw(): boolean;
export function watch(onChange: () => void) {
  window.addEventListener("wheel", onChange, { passive: true });
  window.addEventListener("scroll", onChange, { passive: true });
  return () => {
    window.removeEventListener("wheel", onChange);
    window.removeEventListener("scroll", onChange);
  };
}
export function play() {
  let frame = 0;
  function tick() {
    if (!draw()) return;
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}`,
  },
  {
    name: "images that reserve their space and icons imported by name",
    source: `import { Home01Icon, Settings01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
const icons = { home: Home01Icon, settings: Settings01Icon };
export function Probe({ src, name }: { src: string; name: keyof typeof icons }) {
  return (
    <figure>
      <img src={src} alt="" width={640} height={360} fetchPriority="high" />
      <img src={src} alt="" width={640} height={360} loading="lazy" />
      <Icon icon={icons[name]} aria-hidden="true" />
      <script src="https://js.example.com/v3/" async />
    </figure>
  );
}`,
  },
];

// why: React Doctor skips most of its rules for a file outside src/ when the checkout sits under
// a dot directory, such as .claude/worktrees, so these probes go in src/.
function inAppSource<T extends Probe>(probes: T[]) {
  return probes.map((probe) => ({ ...probe, layer: "src" }));
}

export const performanceProbes: PolicyTopic = {
  rejected: inAppSource(rejected),
  allowed: inAppSource(allowed),
};
