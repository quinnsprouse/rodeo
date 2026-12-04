import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";
import type { RodeoRuleName } from "./rodeo-rules";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-manual-memoization", () => {
  const named = probe(`
import { memo, useCallback, useMemo } from "react";
export const Total = memo(function Total({ items }: { items: number[] }) {
  const sum = useMemo(() => items.reduce((total, item) => total + item, 0), [items]);
  const reset = useCallback(() => sum, [sum]);
  return <output onClick={reset}>{sum}</output>;
});`);
  it("reports each memoizer imported by name, and names it", () => {
    expect(lint(named).map((hit) => hit.message.split("`")[1])).toEqual([
      "memo",
      "useCallback",
      "useMemo",
    ]);
  });

  const throughTheNamespace = probe(`
import * as React from "react";
import Default from "react";
const { useCallback } = React;
export function Total({ items }: { items: number[] }) {
  const sum = React.useMemo(() => items.length, [items]);
  const reset = useCallback(() => sum, [sum]);
  return <output onClick={reset}>{Default.memo.name}</output>;
}`);
  it("reports a memoizer reached through the namespace, the default import, or destructuring", () => {
    expect(rulesHit(throughTheNamespace)).toEqual(
      Array<RodeoRuleName>(3).fill("no-manual-memoization"),
    );
  });

  const compiled = probe(`
import { useState, type MemoExoticComponent } from "react";
export type Memoized = MemoExoticComponent<() => null>;
export function Total({ items }: { items: number[] }) {
  const [offset] = useState(0);
  const sum = items.reduce((total, item) => total + item, offset);
  return <output>{sum}</output>;
}`);
  it("allows values computed during render and other React imports", () => {
    expect(rulesHit(compiled)).toEqual([]);
  });
});
