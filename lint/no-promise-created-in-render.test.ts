import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-promise-created-in-render", () => {
  const created = probe(`
import * as React from "react";
import { use, use as read } from "react";
declare function getProfile(id: string): Promise<{ name: string }>;
export function Profile({ id, saved }: { id: string; saved: Promise<{ name: string }> }) {
  const profile = use(getProfile(id));
  const page = read(fetch("/api/profile"));
  const chained = React.use(saved.then((value) => value.name));
  const delayed = use(new Promise<string>((resolve) => resolve(id)));
  const module = use(import("./panel"));
  return <p>{[profile.name, page.status, chained, delayed, String(module)].join(" ")}</p>;
}`);
  it("reports a promise made in the call to use, however use was imported", () => {
    expect(lint(created).map((hit) => hit.line)).toEqual([6, 7, 8, 9, 10]);
  });

  it("sends the promise to the route loader", () => {
    expect(lint(created)[0]?.message).toContain("return it from the route loader");
  });

  const stable = probe(`
import { createContext, use } from "react";
const Theme = createContext("light");
declare const Route: { useLoaderData(): { visit: Promise<string> } };
declare function use(resource: number): number;
export function Visit({ visit }: { visit: Promise<string> }) {
  return <p className={use(Theme)}>{use(visit)}</p>;
}
export function Page() {
  return <p>{use(Route.useLoaderData().visit)}</p>;
}`);
  it("allows a promise from props or the loader, and a context", () => {
    expect(rulesHit(stable)).toEqual([]);
  });

  const unrelated = probe(`
declare function use(plugin: object): void;
declare function createPlugin(): object;
use(createPlugin());`);
  it("ignores a use function that is not React's", () => {
    expect(rulesHit(unrelated)).toEqual([]);
  });
});
