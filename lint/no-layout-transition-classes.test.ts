import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-layout-transition-classes", () => {
  const layout = probe(`
const cn = (...classes: unknown[]) => classes.join(" ");
export function Probe({ open }: { open: boolean }) {
  return (
    <div className={open ? "h-40 transition-[height]" : "h-0 transition-[height]"}>
      <span className={cn("w-(--progress) hover:transition-[opacity,width]", open && "transition-[grid-template-rows]")} />
      <span className="[transition:max-height_200ms] [transition-property:padding-left,color]" />
    </div>
  );
}`);
  it("reports each class that transitions a layout property", () => {
    expect(lint(layout).map((hit) => hit.message.split('"')[1])).toEqual([
      "transition-[height]",
      "transition-[height]",
      "hover:transition-[opacity,width]",
      "transition-[grid-template-rows]",
      "[transition:max-height_200ms]",
      "[transition-property:padding-left,color]",
    ]);
  });

  it("names the property and the properties that animate off the main thread", () => {
    const [hit] = lint(layout).slice(2);
    expect(hit?.message).toContain("transitions width");
    expect(hit?.message).toContain("origin-left scale-x-(--progress) with transition-transform");
  });

  const composited = probe(`
export function Probe() {
  return (
    <div className="origin-left scale-x-(--progress) transition-transform duration-(--motion-duration)">
      <span className="transition-[opacity,translate] transition-colors h-40 w-full" />
      <span className="transition-[filter,clip-path,box-shadow]" />
    </div>
  );
}`);
  it("allows transitions that leave layout alone, and layout classes that do not animate", () => {
    expect(rulesHit(composited)).toEqual([]);
  });

  const kit = probe(
    `export function Panel() {
  return <div className="h-(--collapsible-panel-height) transition-[height]" />;
}`,
    "src/components/ui/probe-panel.tsx",
  );
  it("leaves a measured height to the kit", () => {
    expect(rulesHit(kit)).toEqual([]);
  });
});
