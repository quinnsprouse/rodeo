import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";
import type { RodeoRuleName } from "./rodeo-rules";

const { probe, lint, rulesHit } = ruleProbes();

describe("no-effects", () => {
  const imported = probe(`
import { useEffect, useLayoutEffect as useLayout, useInsertionEffect } from "react";
export const hooks = [useEffect, useLayout, useInsertionEffect];`);
  it("reports each effect hook imported by name, renamed or not", () => {
    expect(rulesHit(imported)).toEqual(Array<RodeoRuleName>(3).fill("no-effects"));
  });

  const throughNamespace = probe(`
import * as React from "react";
export const direct = React.useEffect;
export const computed = React["useLayoutEffect"];
export const { useInsertionEffect } = React;`);
  it("reports an effect hook reached through the React namespace", () => {
    expect(rulesHit(throughNamespace)).toEqual(Array<RodeoRuleName>(3).fill("no-effects"));
  });

  const reExported = probe(`
import { useEffect } from "./react-hooks";
export const run = useEffect;`);
  it("reports an effect hook that another module re-exports", () => {
    expect(rulesHit(reExported)).toEqual(["no-effects"]);
  });

  it("names the hook and its replacements in the message", () => {
    expect(lint(reExported)[0]?.message).toContain("useEffect is banned");
    expect(lint(reExported)[0]?.message).toContain("useSyncExternalStore");
  });

  const replacements = probe(`
import { useState, useSyncExternalStore } from "react";
function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  return () => window.removeEventListener("online", onChange);
}
export function Probe({ label }: { label: string }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const [count, setCount] = useState(0);
  const title = (node: HTMLElement | null) => node?.setAttribute("title", label);
  return <button ref={title} type="button" onClick={() => setCount(count + 1)}>{online ? count : label}</button>;
}`);
  it("allows an external store, a ref callback, and an event handler", () => {
    expect(rulesHit(replacements)).toEqual([]);
  });
});
