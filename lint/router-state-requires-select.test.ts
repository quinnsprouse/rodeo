import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();

describe("router-state-requires-select", () => {
  const whole = probe(`
import { useMatches, useRouterState as useRouting } from "@tanstack/react-router";
export function Progress() {
  const state = useRouting();
  const matches = useMatches({});
  const strict = useRouting({ structuralSharing: true });
  return <p>{[state.status, matches.length, strict.isLoading].join(" ")}</p>;
}`);
  it("reports a hook that subscribes to the whole router state, renamed or not", () => {
    expect(lint(whole).map((hit) => hit.line)).toEqual([4, 5, 6]);
  });

  it("shows a select for the hook it reports", () => {
    expect(lint(whole).map((hit) => hit.message)).toEqual([
      expect.stringContaining("useRouterState({ select: (state) => state.location.pathname })"),
      expect.stringContaining("useMatches({ select: (matches) => matches.at(-1)?.routeId })"),
      expect.stringContaining("useRouterState() without select"),
    ]);
  });

  const selected = probe(`
import { useLocation, useMatches, useRouterState } from "@tanstack/react-router";
const pending = { select: (state: { isLoading: boolean }) => state.isLoading };
export function Progress() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const leaf = useMatches({ select: (matches) => matches.at(-1)?.routeId });
  const loading = useRouterState(pending);
  return <p>{[path, leaf, loading, useLocation().hash].join(" ")}</p>;
}`);
  it("allows a select, and hooks that already read one slice", () => {
    expect(rulesHit(selected)).toEqual([]);
  });

  const unrelated = probe(`
declare function useRouterState(): { ready: boolean };
export function Probe() {
  return <p>{String(useRouterState().ready)}</p>;
}`);
  it("ignores a hook of the same name from another module", () => {
    expect(rulesHit(unrelated)).toEqual([]);
  });
});
