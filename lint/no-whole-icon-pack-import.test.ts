import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { lint, probe, rulesHit } = ruleProbes();

describe("no-whole-icon-pack-import", () => {
  const whole = probe(`
import * as Icons from "@hugeicons/core-free-icons";
export * from "@hugeicons/core-free-icons";
export function iconFor(name: keyof typeof Icons) {
  return Icons[name];
}
export const lazyIcons = () => import("@hugeicons/core-free-icons");`);
  it("reports a namespace import, a re-export of everything, and a dynamic import", () => {
    expect(lint(whole).map((hit) => hit.line)).toEqual([2, 3, 7]);
  });

  it("names the map of icons as the fix", () => {
    expect(lint(whole)[0]?.message).toContain("const icons = { home: Home01Icon");
  });

  const named = probe(`
import { Home01Icon, Settings01Icon } from "@hugeicons/core-free-icons";
import type * as IconTypes from "@hugeicons/core-free-icons";
import * as z from "zod/mini";
const icons = { home: Home01Icon, settings: Settings01Icon };
export const iconName = z.enum(["home", "settings"]);
export type IconName = keyof typeof IconTypes;
export function iconFor(name: keyof typeof icons) {
  return icons[name];
}`);
  it("allows icons imported by name, types, and another package's namespace", () => {
    expect(rulesHit(named)).toEqual([]);
  });
});
