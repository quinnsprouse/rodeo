import { themeClasses as theme } from "#tooling/theme-classes";

import type { Probe, PolicyTopic, RejectedProbe } from "./probe";

const rejected: RejectedProbe[] = [
  {
    name: "a caller styling the SVG inside Button",
    rule: "outtrue(no-reach-in-selectors)",
    layer: "src/components",
    source: `import { Button } from "@/components/ui/button";
export function Probe() { return <Button className="[&_svg:not([class*=size-])]:size-4">Save</Button>; }`,
  },
  {
    name: "a live result rendered as a paragraph with an explicit status role",
    rule: "jsx-a11y(prefer-tag-over-role)",
    source: `export function Probe({ count }: { count: number }) {
  return <p role="status">{count} items</p>;
}`,
  },
  {
    name: "a submit hidden in a spread without a confirmation or a reason",
    rule: "typescript(TS2322)",
    source: `import { Button } from "@/components/ui/button";
const props = { type: "submit" } as const;
export function Probe() {
  return <Button {...props}>Place order</Button>;
}`,
  },
  {
    name: "a destructive Button marked safe to press",
    rule: "typescript(TS2322)",
    source: `import { Button } from "@/components/ui/button";
export function Probe() {
  return <Button variant="destructive" agentMayPress="Undo is available">Delete</Button>;
}`,
  },
  {
    name: "a native button where the kit has Button",
    rule: "outtrue(no-rebuilt-primitives)",
    source: `export function Probe({ onSave }: { onSave: () => void }) {
  return <button type="button" onClick={onSave}>Save</button>;
}`,
  },
  {
    name: "a native checkbox, which the kit owns even before it has a Checkbox",
    rule: "outtrue(no-rebuilt-primitives)",
    source: `export function Probe() {
  return <input type="checkbox" aria-label="Notifications" checked readOnly />;
}`,
  },
  {
    name: "a native select, which the kit owns even before it has a Select",
    rule: "outtrue(no-rebuilt-primitives)",
    source: `export function Probe() {
  return (
    <select aria-label="Plan" defaultValue="pro">
      <option value="pro">Pro</option>
    </select>
  );
}`,
  },
  {
    name: "a UI SDK part imported outside the kit",
    rule: "outtrue(wrapped-libraries)",
    layer: "src/components",
    source: `import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
export function Probe() {
  return (
    <Switch aria-label="Notifications">
      <SwitchThumb />
    </Switch>
  );
}`,
  },
  {
    name: "a kit variant typed as any string",
    rule: "outtrue(closed-variants)",
    layer: "src/components/ui",
    source: `export function Probe({ variant }: { variant: string }) {
  return <span data-variant={variant} />;
}`,
  },
  {
    name: "a kit component named for a page and a tier",
    rule: "outtrue(primitive-naming)",
    layer: "src/components/ui",
    file: "pricing-card-pro.tsx",
    source: `export function PricingCardPro() { return <section aria-label="Pro plan" />; }`,
  },
  {
    name: "a kit look chosen with a boolean prop",
    rule: "outtrue(no-boolean-variants)",
    layer: "src/components/ui",
    source: `export function Probe({ isPrimary }: { isPrimary?: boolean }) {
  return <span data-primary={isPrimary} />;
}`,
  },
  {
    name: "a class forced with the important modifier",
    rule: "outtrue(no-important)",
    source: `export function Probe() { return <p className="mt-${theme.space}!">Ready</p>; }`,
  },
  {
    name: "an icon-only Button with no name",
    rule: "outtrue(icon-button-label)",
    source: `import { Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
export function Probe({ onSave }: { onSave: () => void }) {
  return (
    <Button size="icon" onClick={onSave}>
      <Icon icon={Tick02Icon} />
    </Button>
  );
}`,
  },
  {
    name: "a submit Button an agent could press alone",
    rule: "rodeo(submit-requires-agent-confirm)",
    source: `import { Button } from "@/components/ui/button";
export function Probe({ send }: { send: () => void }) {
  return (
    <form action={send}>
      <Button type="submit">Send feedback</Button>
    </form>
  );
}`,
  },
  {
    name: "a destructive Button with a blank confirmation",
    rule: "rodeo(submit-requires-agent-confirm)",
    source: `import { Button } from "@/components/ui/button";
export function Probe({ remove }: { remove: () => void }) {
  return <Button variant="destructive" data-agent-confirm=" " onClick={remove}>Delete account</Button>;
}`,
  },
];

const allowed: Probe[] = [
  {
    name: "a caller placing Button itself by its position among siblings",
    layer: "src/components",
    source: `import { Button } from "@/components/ui/button";
export function Probe() { return <Button className="[&:nth-child(2)]:mt-m">Save</Button>; }`,
  },
  {
    name: "the native live result and a protected non-submit action",
    source: `import { Button } from "@/components/ui/button";
export function Probe({ count, onPay }: { count: number; onPay: () => void }) {
  return (
    <div>
      <output>{count} items</output>
      <Button type="button" disabled={count === 0} data-agent-confirm="Pays for the order" onClick={onPay}>
        Pay
      </Button>
    </div>
  );
}`,
  },
  {
    name: "a translated confirmation and a message supplied at runtime",
    source: `import { Button } from "@/components/ui/button";
export function Probe({ message }: { message: string }) {
  return <>
    <Button variant="destructive" data-agent-confirm="削除します">削除</Button>
    <Button type="submit" data-agent-confirm={message}>Send</Button>
  </>;
}`,
  },
  {
    name: "a submit Button left to a person, and a search an agent may press alone",
    source: `import { Button } from "@/components/ui/button";
export function Probe({ record, search }: { record: () => void; search: () => void }) {
  return (
    <>
      <form action={record}>
        <Button type="submit" data-agent-confirm="Records this visit">Save visit</Button>
      </form>
      <form action={search}>
        <Button type="submit" agentMayPress="Only searches the docs">Search</Button>
      </form>
    </>
  );
}`,
  },
  {
    name: "a decorative layer that covers the screen",
    source: `export function Probe() {
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 ${theme.surface}" />;
}`,
  },
  {
    name: "a named icon Button, placed by its className",
    source: `import { Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
export function Probe({ onSave }: { onSave: () => void }) {
  return (
    <Button size="icon" aria-label="Save" onClick={onSave} className="mt-${theme.space} size-10">
      <Icon icon={Tick02Icon} aria-hidden="true" />
    </Button>
  );
}`,
  },
  {
    name: "a kit component wrapping a UI SDK part with closed variants",
    layer: "src/components/ui",
    source: `import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
type ProbeSwitchProps = ComponentProps<typeof Switch> & { variant?: "default" | "quiet"; size?: "default" | "small" };
export function ProbeSwitch({ variant = "default", size = "default", className, ...props }: ProbeSwitchProps) {
  return (
    <Switch data-variant={variant} data-size={size} className={cn("inline-flex rounded-full ${theme.surface}", className)} {...props}>
      <SwitchThumb className="block rounded-full ${theme.surface}" />
    </Switch>
  );
}`,
  },
];

export const designSystemProbes: PolicyTopic = { rejected, allowed };
