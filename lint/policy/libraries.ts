import { themeClasses as theme } from "#tooling/theme-classes";

import { kitStandIn, type Probe, type PolicyTopic, type RejectedProbe } from "./probe";

const rejected: RejectedProbe[] = [
  {
    name: "classic Zod imports",
    rule: "eslint(no-restricted-imports)",
    source: `import { z } from "zod";
export const schema = z.object({ id: z.string() });`,
  },
  {
    name: "icon libraries other than Hugeicons, at any import depth",
    rule: "eslint(no-restricted-imports)",
    source: `import { CheckIcon } from "@heroicons/react/24/outline";
export function Probe() { return <CheckIcon aria-hidden="true" />; }`,
  },
  {
    name: "skeleton libraries other than skullet",
    rule: "eslint(no-restricted-imports)",
    source: `import LoadingSkeleton from "react-loading-skeleton";
export function Probe() { return <LoadingSkeleton count={3} />; }`,
  },
  {
    name: "number and text animation libraries other than torph",
    rule: "eslint(no-restricted-imports)",
    source: `import NumberFlow from "@number-flow/react";
export function Probe({ total }: { total: number }) { return <NumberFlow value={total} />; }`,
  },
  {
    name: "the Next.js adapter for glimm",
    rule: "eslint(no-restricted-imports)",
    source: `import { TransitionLink } from "glimm/next";
export function Probe() { return <TransitionLink href="/">Home</TransitionLink>; }`,
  },
  {
    name: "motion components, which load the full library with the page",
    rule: "rodeo(no-heavy-motion-imports)",
    source: `import { motion } from "motion/react";
export function Probe() { return <motion.div animate={{ opacity: 1 }} />; }`,
  },
  {
    name: "the full animate where the mini one fits",
    rule: "rodeo(no-heavy-motion-imports)",
    file: "slide.ts",
    source: `import { animate } from "motion";
export function slide(element: HTMLElement) { return animate(element, { x: 8 }); }`,
  },
  {
    name: "the legacy framer-motion package",
    rule: "eslint(no-restricted-imports)",
    source: `import { motion } from "framer-motion";
export function Probe() { return <motion.div animate={{ opacity: 1 }} />; }`,
  },
  {
    name: "the bare cn package that shadcn add writes",
    rule: "eslint(no-restricted-imports)",
    layer: "src/components/ui",
    source: `import { cn } from "cn";
export function Probe({ className }: { className?: string }) {
  return <span className={cn("${theme.text}", className)} />;
}`,
  },
  {
    name: "the Base UI parts that shadcn add writes",
    rule: "eslint(no-restricted-imports)",
    layer: "src/components/ui",
    source: `import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
export function Probe() {
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger>Open</DialogPrimitive.Trigger>
    </DialogPrimitive.Root>
  );
}`,
  },
  {
    name: "drawing an icon with HugeiconsIcon instead of Icon",
    rule: "eslint(no-restricted-imports)",
    layer: "src/components",
    source: `import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
export function Probe() { return <HugeiconsIcon icon={CheckmarkCircle02Icon} aria-hidden="true" />; }`,
  },
  {
    name: "Vite imported past Vite+",
    rule: "eslint(no-restricted-imports)",
    file: "vite-direct.ts",
    source: `import { defineConfig } from "vite";
export const config = defineConfig({});`,
  },
  {
    name: "Vitest imported past Vite+",
    rule: "eslint(no-restricted-imports)",
    file: "vitest-direct.test.ts",
    source: `import { expect, it } from "vitest";
it("adds", () => { expect(1 + 1).toBe(2); });`,
  },
  {
    name: "classic Zod imports in src/lib",
    rule: "eslint(no-restricted-imports)",
    layer: "src/lib",
    source: `import { z } from "zod";
export const schema = z.object({ id: z.string() });`,
  },
];

const allowed: Probe[] = [
  {
    name: "the theme's cn, Icon, and a Hugeicons type",
    layer: "src/components/ui",
    source: `import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
export function Probe({ icon = CheckmarkCircle02Icon, className }: { icon?: IconSvgElement; className?: string }) {
  return <Icon icon={icon} className={cn("${theme.text}", className)} aria-hidden="true" />;
}`,
  },
  {
    name: "text that morphs in place and skeletons drawn from the real component",
    source: `import { use, useState } from "react";
import { Skeleton, SkeletonBox, SkeletonSuspense } from "skullet/react";
import { TextMorph } from "torph/react";
import { ProbeButton } from "${kitStandIn}";
interface Profile { name: string; bio: string }
const sampleProfile: Profile = { name: "Sample Person", bio: "One line about this person." };
function ProfileCard({ profile }: { profile: Profile }) {
  return (
    <article className="${theme.radius} ${theme.surface} p-${theme.space}">
      <h2 className="${theme.heading} ${theme.weight}">{profile.name}</h2>
      <p className="${theme.text} ${theme.mutedText}">{profile.bio}</p>
    </article>
  );
}
function StreamedProfile({ profile }: { profile: Promise<Profile> }) {
  return <ProfileCard profile={use(profile)} />;
}
export function Streamed({ profile }: { profile: Promise<Profile> }) {
  return (
    <SkeletonSuspense skeleton={<ProfileCard profile={sampleProfile} />} label="Loading profile">
      <StreamedProfile profile={profile} />
    </SkeletonSuspense>
  );
}
export function Fetched({ profile }: { profile: Profile | null }) {
  return (
    <Skeleton data={profile} sample={sampleProfile} label="Loading profile">
      {(loaded) => <ProfileCard profile={loaded} />}
    </Skeleton>
  );
}
export function ChartPlaceholder() {
  return <SkeletonBox width="100%" height={240} />;
}
export function CopyButton() {
  const [copied, setCopied] = useState(false);
  return (
    <ProbeButton onClick={() => setCopied(true)}>
      <TextMorph>{copied ? "Copied" : "Copy"}</TextMorph>
    </ProbeButton>
  );
}
export function Total({ total }: { total: number }) {
  return (
    <p className="${theme.heading} ${theme.weight} tabular-nums">
      <TextMorph>{\`$\${total.toLocaleString("en")}\`}</TextMorph>
    </p>
  );
}`,
  },
  {
    name: "a sweep on a milestone, across the page and inside one card",
    source: `import { useNavigate } from "@tanstack/react-router";
import { GlimmProvider, GlimmScope, useGlimm, type GlimmScopeHandle } from "glimm/react";
import { useRef, useState, type ReactNode } from "react";
import { ProbeButton } from "${kitStandIn}";
export function CheckoutLayout({ children, theme }: { children: ReactNode; theme: "light" | "dark" }) {
  return (
    <GlimmProvider palette="prism" brightness={theme === "dark" ? 0.85 : 1}>
      {children}
    </GlimmProvider>
  );
}
export function PublishButton() {
  const navigate = useNavigate();
  const { sweep } = useGlimm();
  return (
    <ProbeButton onClick={() => sweep(() => navigate({ to: "/", viewTransition: false }))}>
      Publish
    </ProbeButton>
  );
}
export function PlanCard() {
  const scope = useRef<GlimmScopeHandle>(null);
  const [plan, setPlan] = useState("Free");
  return (
    <div className="h-[200px] *:h-full">
      <GlimmScope ref={scope} curve={0.06} bandTight={34}>
        <article className="h-full ${theme.radius} ${theme.surface} p-${theme.space}">
          <p className="${theme.heading} ${theme.weight}">{plan}</p>
          <ProbeButton onClick={() => scope.current?.play({ change: () => setPlan("Pro") })}>
            Upgrade
          </ProbeButton>
        </article>
      </GlimmScope>
    </div>
  );
}`,
  },
  {
    name: "m components under MotionProvider, and the mini animate with a spring",
    source: `import { spring } from "motion";
import { animate } from "motion/mini";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion-provider";
export function SettingsLayout({ children }: { children: ReactNode }) {
  return <MotionProvider features="layout">{children}</MotionProvider>;
}
export function Notice({ shown }: { shown: boolean }) {
  return (
    <AnimatePresence initial={false}>
      {shown && (
        <m.p
          key="notice"
          layout
          className="${theme.text} ${theme.mutedText}"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          Saved
        </m.p>
      )}
    </AnimatePresence>
  );
}
export function nudge(element: HTMLElement) {
  return animate(
    element,
    { transform: "translateX(8px)" },
    { type: spring, bounce: 0.2, duration: 0.3 },
  );
}`,
  },
];

export const libraryProbes: PolicyTopic = { rejected, allowed };
