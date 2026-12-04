import { describe, expect, it } from "vite-plus/test";

import { hintsFor, lintHints } from "#tooling/lint-hints";

import { lintConfig } from "./config";

function configuredRule(code: string) {
  const [, plugin = "", rule = ""] = /^([a-z0-9-]+)\((.+)\)$/.exec(code) ?? [];
  return plugin === "eslint" ? rule : `${plugin}/${rule}`;
}

function reportsAnError(setting: unknown) {
  return (Array.isArray(setting) ? setting[0] : setting) === "error";
}

describe("Lint hints", () => {
  it("explain only rules that lint/config.ts turns on", () => {
    const rules: Record<string, unknown> = lintConfig.rules;
    expect(
      Object.keys(lintHints).filter((code) => !reportsAnError(rules[configuredRule(code)])),
      "Delete each hint listed here from scripts/lib/lint-hints.mjs, or fix its rule name. A hint for a rule that is off never reaches an agent.",
    ).toEqual([]);
  });

  it("follow lint output with the hint for each rule it reports, once", () => {
    const output = [
      "src/a.tsx:2:1: error shadcn(no-unknown-classes): Unknown class text-sm.",
      "src/a.tsx:3:1: error shadcn(no-unknown-classes): Unknown class rounded-md.",
      "  x eslint(complexity): Function has a complexity of 24.",
    ].join("\n");

    expect(hintsFor(output).trim().split("\n")).toEqual([
      "What these rules mean in this repo:",
      `eslint(complexity): ${lintHints["eslint(complexity)"]}`,
      `shadcn(no-unknown-classes): ${lintHints["shadcn(no-unknown-classes)"]}`,
    ]);
  });

  it("add nothing to output that reports no rule with a hint", () => {
    expect(hintsFor("src/a.tsx:2:1: error eslint(no-alert): Unexpected alert.")).toBe("");
  });
});
