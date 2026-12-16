import type { PolicyTopic } from "./probe";

export const accessibilityProbes: PolicyTopic = {
  rejected: [
    {
      name: "an inaccessible label on a plain container",
      rule: "outtrue(aria-label-needs-role)",
      layer: "src/components",
      source: `export function Probe() { return <div aria-label="Order details">Ready</div>; }`,
    },
    {
      name: "a dialog with no accessible name",
      rule: "outtrue(dialog-needs-name)",
      layer: "src/components",
      source: `export function Probe() { return <dialog><h2>Send message</h2></dialog>; }`,
    },
    {
      name: "an unnamed SVG with an image role",
      rule: "outtrue(image-needs-name)",
      layer: "src/components",
      source: `export function Probe() { return <svg role="img"><path d="M0 0h4v4z" /></svg>; }`,
    },
    {
      name: "a label pointing to the wrong checkbox",
      rule: "outtrue(no-dangling-label)",
      layer: "src/components/ui",
      source: `export function Probe() {
  return (
    <>
      <label htmlFor="receive">Subscribe</label>
      <input type="checkbox" id="send" defaultChecked />
    </>
  );
}`,
    },
    {
      name: "a kit button still in the tab order under aria-hidden",
      rule: "outtrue(no-hidden-focusable)",
      layer: "src/components",
      source: `import { Button } from "@/components/ui/button";
export function Probe() { return <div aria-hidden="true"><Button>Save</Button></div>; }`,
    },
    {
      name: "an explicit live region hidden from screen readers",
      rule: "outtrue(no-hidden-live-region)",
      layer: "src/components",
      source: `export function Probe() { return <span aria-live="polite" className="hidden">Ready</span>; }`,
    },
    {
      name: "a router link revealed only on hover",
      rule: "outtrue(reveal-on-focus)",
      layer: "src/components",
      source: `import { Link } from "@tanstack/react-router";
export function Probe() {
  return (
    <div className="group">
      <Link to="/" className="opacity-0 group-hover:opacity-100">
        Home
      </Link>
    </div>
  );
}`,
    },
    {
      name: "a polite announcement mounted together with its text",
      rule: "outtrue(stable-live-region)",
      layer: "src/components",
      source: `export function Probe({ ready }: { ready: boolean }) {
  return <>{ready && <span aria-live="polite">Ready</span>}</>;
}`,
    },
    {
      name: "smooth scrolling regardless of motion preference",
      rule: "outtrue(reduced-motion-scroll)",
      layer: "src/components",
      source: `import { Button } from "@/components/ui/button";
export function Probe() {
  return <Button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Back to top</Button>;
}`,
    },
  ],
  allowed: [
    {
      name: "a named section",
      layer: "src/components",
      source: `export function Probe() { return <section aria-label="Order details">Ready</section>; }`,
    },
    {
      name: "a dialog named by its heading",
      layer: "src/components",
      source: `export function Probe() {
  return (
    <dialog aria-labelledby="subject">
      <h2 id="subject">Send message</h2>
    </dialog>
  );
}`,
    },
    {
      name: "an SVG named by its title",
      layer: "src/components",
      source: `export function Probe() { return <svg role="img"><title>Northbound</title><path d="M0 0h4v4z" /></svg>; }`,
    },
    {
      name: "a label pointing to its checkbox",
      layer: "src/components/ui",
      source: `export function Probe() {
  return (
    <>
      <label htmlFor="receive">Subscribe</label>
      <input type="checkbox" id="receive" defaultChecked />
    </>
  );
}`,
    },
    {
      name: "a hidden subtree that is also inert",
      layer: "src/components",
      source: `import { Button } from "@/components/ui/button";
export function Probe() { return <div aria-hidden="true" inert><Button>Save</Button></div>; }`,
    },
    {
      name: "a persistent live region with changing text",
      layer: "src/components",
      source: `export function Probe({ ready }: { ready: boolean }) {
  return (
    <span aria-live="polite" className="sr-only">
      {ready ? "Ready" : ""}
    </span>
  );
}`,
    },
    {
      name: "a router link also revealed on keyboard focus",
      layer: "src/components",
      source: `import { Link } from "@tanstack/react-router";
export function Probe() {
  return (
    <div className="group">
      <Link to="/" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
        Home
      </Link>
    </div>
  );
}`,
    },
    {
      name: "a scroll that can be instant",
      layer: "src/components",
      source: `import { Button } from "@/components/ui/button";
export function Probe({ reduced }: { reduced: boolean }) {
  return (
    <Button onClick={() => window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" })}>
      Back to top
    </Button>
  );
}`,
    },
  ],
};
