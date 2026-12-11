import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-fresh-store-snapshot", () => {
  const inline = probe(`
import { useSyncExternalStore } from "react";
declare function subscribe(onChange: () => void): () => void;
export function useViewport() {
  return useSyncExternalStore(
    subscribe,
    () => ({ width: window.innerWidth, height: window.innerHeight }),
    () => [0, 0],
  );
}`);
  it("reports an inline snapshot that builds an object or an array", () => {
    expect(lint(inline).map((hit) => hit.line)).toEqual([7, 8]);
    expect(lint(inline).map((hit) => hit.message.split(" ").slice(0, 5).join(" "))).toEqual([
      "getSnapshot returns a new object",
      "getServerSnapshot returns a new array",
    ]);
  });

  const named = probe(`
import { useState, useSyncExternalStore } from "react";
declare function subscribe(onChange: () => void): () => void;
const items = new Map<string, number>();
function getIds() {
  if (items.size === 0) return [];
  return [...items.keys()].filter((id) => id !== "draft");
}
const getTotals = () => Object.fromEntries(items) as Record<string, number>;
function createStore() {
  return { subscribe, getSnapshot: () => new Set(items.keys()) };
}
export function useItems() {
  const [store] = useState(createStore);
  const ids = useSyncExternalStore(subscribe, getIds, getIds);
  const totals = useSyncExternalStore(subscribe, getTotals, () => 0);
  return { ids, totals, live: useSyncExternalStore(store.subscribe, store.getSnapshot, () => 0) };
}`);
  it("follows a snapshot to its function, a store method included", () => {
    expect(lint(named).map((hit) => hit.line)).toEqual([6, 7, 9, 11]);
  });

  it("names the cached snapshot as the fix", () => {
    expect(lint(inline)[0]?.message).toContain("src/hooks/use-play-on-view.ts");
  });

  const cached = probe(`
import { useState, useSyncExternalStore } from "react";
type Size = { width: number; height: number };
const onServer: Size = { width: 0, height: 0 };
function createViewport() {
  let size = onServer;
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
export function useViewport() {
  const [viewport] = useState(createViewport);
  const size = useSyncExternalStore(viewport.subscribe, viewport.getSnapshot, () => onServer);
  const wide = useSyncExternalStore(viewport.subscribe, () => window.innerWidth > 800, () => false);
  const label = useSyncExternalStore(viewport.subscribe, () => \`\${window.innerWidth}\`, () => "");
  return { size, wide, label };
}`);
  it("allows a cached object and a primitive computed on each call", () => {
    expect(rulesHit(cached)).toEqual([]);
  });

  const resolved = probe(`
import { useSyncExternalStore } from "react";
declare function subscribe(onChange: () => void): () => void;
declare const stamp: string;
const clock = { subscribe, getSnapshot: () => ({ now: Date.now() }) };
const draft = { subscribe, getSnapshot: () => ({ text: "" }) };
function getIds() {
  return [stamp];
}
export function useClock() {
  return useSyncExternalStore(clock.subscribe, clock.getSnapshot, () => 0);
}
export function useStore(store: { getSnapshot(): string }, getIds: () => string) {
  const parsed = useSyncExternalStore(subscribe, () => Date.parse(stamp), () => 0);
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  return [parsed, hash, useSyncExternalStore(subscribe, store.getSnapshot, () => ""), useSyncExternalStore(subscribe, getIds, () => "")];
}`);
  it("follows each snapshot through scope, not by name", () => {
    expect(lint(resolved).map((hit) => hit.line)).toEqual([5]);
  });

  const aliases = probe(`
import { useSyncExternalStore as read } from "react";
import * as React from "react";
declare function subscribe(onChange: () => void): () => void;
export function useSize() {
  return [read(subscribe, () => [], () => 0), React.useSyncExternalStore(subscribe, () => ({}), () => 0)];
}
export function testOtherLibrary(useSyncExternalStore: Function) {
  return useSyncExternalStore(subscribe, () => []);
}`);
  it("recognizes React aliases and ignores unrelated names", () => {
    expect(lint(aliases).map((hit) => hit.line)).toEqual([6, 6]);
  });
});
