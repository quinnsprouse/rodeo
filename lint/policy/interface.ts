import type { PolicyTopic } from "./probe";

export const interfaceProbes: PolicyTopic = {
  rejected: [
    {
      name: "ellipsis without clipping or a single line",
      rule: "outtrue(complete-truncation)",
      layer: "src/components",
      source: `export function Probe({ name }: { name: string }) { return <p className="text-ellipsis">{name}</p>; }`,
    },
    {
      name: "a grid track that grows with an unbroken name",
      rule: "outtrue(minmax-fr-tracks)",
      layer: "src/components",
      source: `export function Probe({ name }: { name: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto]">
      <span>{name}</span>
      <span>View</span>
    </div>
  );
}`,
    },
    {
      name: "an Icon that can shrink beside a long name",
      rule: "outtrue(no-squashed-icons)",
      layer: "src/components",
      source: `import { Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
export function Probe({ name }: { name: string }) {
  return (
    <div className="flex">
      <Icon icon={Tick02Icon} />
      <span>{name}</span>
    </div>
  );
}`,
    },
    {
      name: "a disabled variant that cannot match an anchor",
      rule: "outtrue(no-dead-variants)",
      layer: "src/components",
      source: `export function Probe() { return <a href="/" className="disabled:opacity-50">Home</a>; }`,
    },
    {
      name: "a transparent Motion link still in the tab order",
      rule: "outtrue(inert-when-invisible)",
      layer: "src/components",
      source: `import * as m from "motion/react-m";
export function Probe() { return <m.a href="/" animate={{ opacity: 0 }}>Home</m.a>; }`,
    },
    {
      name: "one Motion layoutId shared by every row",
      rule: "outtrue(unique-layout-id)",
      layer: "src/components",
      source: `import * as m from "motion/react-m";
export function Probe({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((id) => (
        <m.div key={id} layoutId="row">
          {id}
        </m.div>
      ))}
    </>
  );
}`,
    },
    {
      name: "a Tailwind utility name in a list of CSS transition properties",
      rule: "outtrue(valid-transition-list)",
      layer: "src/components/ui",
      source: `export function Probe() { return <span className="transition-[opacity,colors]" />; }`,
    },
    {
      name: "a transform transition that misses the scale utility",
      rule: "outtrue(transition-covers-change)",
      layer: "src/components/ui",
      source: `export function Probe() { return <span className="transition-[transform,opacity] hover:scale-105" />; }`,
    },
    {
      name: "mouse hover state that a tap can leave on",
      rule: "outtrue(no-sticky-hover)",
      layer: "src/components",
      source: `import { useState } from "react";
export function Probe() {
  const [hovered, setHovered] = useState(false);
  return (
    <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      {String(hovered)}
    </div>
  );
}`,
    },
  ],
  allowed: [
    {
      name: "single line truncation",
      layer: "src/components",
      source: `export function Probe({ name }: { name: string }) { return <p className="truncate">{name}</p>; }`,
    },
    {
      name: "a grid track that can shrink below its content width",
      layer: "src/components",
      source: `export function Probe({ name }: { name: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto]">
      <span>{name}</span>
      <span>View</span>
    </div>
  );
}`,
    },
    {
      name: "an Icon that keeps its size beside a long name",
      layer: "src/components",
      source: `import { Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
export function Probe({ name }: { name: string }) {
  return (
    <div className="flex">
      <Icon className="shrink-0" icon={Tick02Icon} />
      <span>{name}</span>
    </div>
  );
}`,
    },
    {
      name: "an aria-disabled variant on an anchor",
      layer: "src/components",
      source: `export function Probe() {
  return (
    <a href="/" aria-disabled="false" className="aria-disabled:opacity-50">
      Home
    </a>
  );
}`,
    },
    {
      name: "an inert transparent Motion link",
      layer: "src/components",
      source: `import * as m from "motion/react-m";
export function Probe() { return <m.a href="/" inert animate={{ opacity: 0 }}>Home</m.a>; }`,
    },
    {
      name: "a Motion layoutId per row",
      layer: "src/components",
      source: `import * as m from "motion/react-m";
export function Probe({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((id) => (
        <m.div key={id} layoutId={id}>
          {id}
        </m.div>
      ))}
    </>
  );
}`,
    },
    {
      name: "a list of CSS transition properties",
      layer: "src/components/ui",
      source: `export function Probe() { return <span className="transition-[opacity,color]" />; }`,
    },
    {
      name: "a transition that includes the scale property",
      layer: "src/components/ui",
      source: `export function Probe() { return <span className="transition-[opacity,scale] hover:scale-105" />; }`,
    },
    {
      name: "pointer hover that skips touch",
      layer: "src/components",
      source: `import { useState } from "react";
export function Probe() {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
    >
      {String(hovered)}
    </div>
  );
}`,
    },
  ],
};
