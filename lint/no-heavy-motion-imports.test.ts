import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";
import type { RodeoRuleName } from "./rodeo-rules";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-heavy-motion-imports", () => {
  const fullComponents = probe(`import { motion, AnimatePresence } from "motion/react";
import * as server from "motion/react-client";
import { motion as bundled } from "motion/react-sync";
export { motion as Motion } from "motion/react";
export function Card({ open }: { open: boolean }) {
  return (
    <AnimatePresence>
      {open && <motion.div key="card" exit={{ opacity: 0 }} />}
      <server.div />
      <bundled.div />
    </AnimatePresence>
  );
}`);
  it("reports motion components, from each entry that ships them", () => {
    const hits = lint(fullComponents);

    expect(hits.map((hit) => hit.line)).toEqual([1, 2, 3, 4]);
    expect(hits.map((hit) => hit.message)).toEqual(
      Array<unknown>(4).fill(expect.stringContaining("import * as m from motion/react-m")),
    );
  });

  const ownProvider = probe(`import { LazyMotion, domAnimation } from "motion/react";
import type { ReactNode } from "react";
export function Animated({ children }: { children: ReactNode }) {
  return <LazyMotion features={domAnimation}>{children}</LazyMotion>;
}`);
  it("sends LazyMotion to the provider that honors reduced motion", () => {
    expect(lint(ownProvider).map((hit) => hit.message)).toEqual([
      expect.stringContaining("MotionProvider from @/components/motion-provider"),
    ]);
  });

  const fullEngine = probe(`import { animate } from "motion";
import { animate as animateValue, useAnimate } from "motion/react";
export function useSlide(element: HTMLElement) {
  const [scope] = useAnimate();
  animate(element, { x: 8 });
  animateValue(element, { x: 0 });
  return scope;
}`);
  it("reports the full animate and useAnimate, and names the mini ones", () => {
    const hits = lint(fullEngine);

    expect(hits.map((hit) => hit.line)).toEqual([1, 2, 2]);
    expect(hits.map((hit) => hit.message)).toEqual(
      Array<unknown>(3).fill(expect.stringContaining("motion/mini")),
    );
  });

  const hidden = probe(`import * as Motion from "motion/react";
export * from "motion";
export const Box = Motion.motion.div;`);
  it("reports a namespace import or re-export, which hides what ships", () => {
    expect(rulesHit(hidden)).toEqual(Array<RodeoRuleName>(2).fill("no-heavy-motion-imports"));
  });

  const light = probe(`import { spring, stagger } from "motion";
import { animate } from "motion/mini";
import { AnimatePresence, MotionConfig, useReducedMotion, type Transition } from "motion/react";
import type { motion } from "motion/react";
import * as m from "motion/react-m";
import { useAnimate } from "motion/react-mini";
const settle: Transition = { type: "spring", visualDuration: 0.3, bounce: 0.2 };
export type Box = typeof motion.div;
export function Panel({ open }: { open: boolean }) {
  const [scope] = useAnimate();
  const still = useReducedMotion();
  return (
    <MotionConfig transition={settle}>
      <AnimatePresence>
        {open && <m.div key="panel" ref={scope} exit={{ opacity: 0 }} layout={!still} />}
      </AnimatePresence>
    </MotionConfig>
  );
}
export function slide(element: HTMLElement) {
  return animate(
    element,
    { transform: "translateX(8px)" },
    { type: spring, bounce: 0.2, duration: 0.3, delay: stagger(0.05)(0, 1) },
  );
}`);
  it("allows m components, the mini animate, and the parts that load little", () => {
    expect(rulesHit(light)).toEqual([]);
  });
});

const providers = `import { MotionProvider } from "@/components/motion-provider";
import { GlimmProvider as Sweep, useGlimm } from "glimm/react";
import type { GlimmScope } from "glimm/react";
export function Layout() { return <MotionProvider><Sweep /></MotionProvider>; }`;
const root = probe(providers, "src/routes/__root.tsx");
const layout = probe(providers, "src/routes/_checkout.tsx");
it("keeps motion providers local to the pages that load them", () => {
  expect(
    lint(root)
      .filter((hit) => hit.rule === "no-heavy-motion-imports")
      .map((hit) => hit.line),
  ).toEqual([1, 2]);
  expect(rulesHit(layout)).not.toContain("no-heavy-motion-imports");
});
