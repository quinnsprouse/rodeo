import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-broad-has-variants", () => {
  const broad = probe(`
export function Probe() {
  return (
    <ul className="has-[a:hover]:*:opacity-50 has-checked:**:text-muted-foreground">
      <li className="not-group-has-[a]:hidden md:not-peer-has-checked:flex" />
      <li className="group-has-[input:invalid]:[&>*]:text-destructive peer-has-data-open:hover:**:flex" />
      <li className="[html:has(dialog[open])_&]:overflow-hidden [:root:has(.open)_&]:hidden" />
    </ul>
  );
}`);
  it("reports each variant whose selector ends in every element, or hangs on the root", () => {
    expect(lint(broad).map((hit) => hit.message.split('"')[1])).toEqual([
      "has-[a:hover]:*:opacity-50",
      "has-checked:**:text-muted-foreground",
      "not-group-has-[a]:hidden",
      "md:not-peer-has-checked:flex",
      "group-has-[input:invalid]:[&>*]:text-destructive",
      "peer-has-data-open:hover:**:flex",
      "[html:has(dialog[open])_&]:overflow-hidden",
      "[:root:has(.open)_&]:hidden",
    ]);
  });

  it("gives each shape its own fix", () => {
    const messages = lint(broad).map((hit) => hit.message);
    expect(messages[0]).toContain("give each child that changes its own group-has-[...]: class");
    expect(messages[2]).toContain("Style the opposite case instead");
    expect(messages[6]).toContain("Set a data attribute on <html>");
  });

  const narrow = probe(`
export function Probe() {
  return (
    <div className="group has-[a:hover]:bg-card has-checked:ring-1 not-has-[a]:hidden *:has-[a]:flex">
      <input className="peer" type="checkbox" aria-label="Notifications" />
      <p className="group-has-[input:invalid]:text-destructive peer-has-checked:flex" />
      <p className="group-not-has-[a]:hidden group-has-data-open:not-first:flex *:rounded-s" />
      <p className="in-data-[menu=open]:hidden [.card:has(img)_&]:flex" />
    </div>
  );
}`);
  it("allows :has() on the element it styles and on an ancestor of a class", () => {
    expect(rulesHit(narrow)).toEqual([]);
  });
});
