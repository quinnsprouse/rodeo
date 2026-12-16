import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-module-scope-worker-io", () => {
  const entry = probe(
    `const result = await fetch("data:text/plain,ready");
export const ready = result.ok;`,
    "src/server.ts",
  );
  const boot = probe(
    `export const refresh = (() => globalThis.setInterval(() => 1, 500))();
export class Timer { static id = setTimeout(() => 1, 20); }`,
    "src/start.ts",
  );
  const feature = probe(
    `export const request = globalThis["fetch"]("/data");`,
    "src/features/cart/load.server.ts",
  );

  it("reports startup requests and timers in the entry and server modules", () => {
    const rule = "no-module-scope-worker-io";
    expect(rulesHit(entry)).toEqual([rule]);
    expect(rulesHit(boot)).toEqual([rule, rule]);
    expect(rulesHit(feature)).toEqual([rule]);
  });

  const lazy = probe(
    `export function handle(request: Request) { return fetch(request); }
export const load = () => globalThis.fetch("/items");
export class Timer { id = setTimeout(() => 1, 1000); }
export const server = { fetch(request: Request) { return fetch(request); } };`,
    "src/features/cart/get.server.ts",
  );
  const local = probe(
    `import { fetch } from "./cache";
const setTimeout = (ms: number) => ms;
export const expires = setTimeout(1000);
export const value = fetch("item");`,
    "src/lib/cache.server.ts",
  );
  const browser = probe(`export const data = fetch("/items");`, "src/lib/data.client.ts");

  it("allows deferred work, shadowed names, and browser code", () => {
    expect([lazy, local, browser].flatMap(lint)).toEqual([]);
  });
});
