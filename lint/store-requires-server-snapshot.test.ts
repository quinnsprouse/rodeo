import { expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();
const source = `import { useSyncExternalStore as read } from "react";
import * as React from "react";
export function useValue() {
  read(subscribe, get);
  React.useSyncExternalStore(subscribe, get, undefined);
  read(subscribe, get, void 0);
  read(subscribe, get, null);
  read(subscribe, get, () => false);
  read(...args);
}
function other(read: Function) { return read(subscribe, get); }`;
const app = probe(source);
const client = probe(source, "src/hooks/use-local.client.ts");
const tooling = probe(source, "scripts/src/tool.ts");

it("requires the server snapshot for React stores in shared app code", () => {
  expect(lint(app).map((hit) => hit.line)).toEqual([4, 5, 6, 7]);
  expect(rulesHit(client)).toEqual([]);
  expect(rulesHit(tooling)).toEqual([]);
});
