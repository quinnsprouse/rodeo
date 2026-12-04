import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";
import type { RodeoRuleName } from "./rodeo-rules";

const { probe, rulesHit } = ruleProbes();
const browserTest = "e2e/probe.spec.ts";

describe("no-raised-test-timeout", () => {
  const raised = probe(
    `
import { expect, test } from "./fixtures";
const patient = { intervals: [100], timeout: 10_000 };
test.describe.configure({ timeout: 60_000 });
test("loads", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  testInfo.setTimeout(60_000);
  await expect(page.getByRole("main")).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => page.title(), patient).toBe("Rodeo");
  await expect(async () => { await page.reload(); }).toPass({ "timeout": 10_000 });
});`,
    browserTest,
  );
  it("reports a timeout on a test, a suite, an assertion, a poll, a retried block, and a shared options object", () => {
    expect(rulesHit(raised)).toEqual(Array<RodeoRuleName>(6).fill("no-raised-test-timeout"));
  });

  const defaults = probe(
    `
import { expect, test } from "./fixtures";
test("loads", async ({ page }) => {
  await page.evaluate(() => new Promise((resolve) => { requestIdleCallback(resolve, { timeout: 5000 }); }));
  await expect.poll(() => page.title(), { intervals: [100], message: "The title settles" }).toBe("Rodeo");
});`,
    browserTest,
  );
  it("allows default timeouts and a timeout passed to a browser API", () => {
    expect(rulesHit(defaults)).toEqual([]);
  });

  const appCode = probe(`export const request = { timeout: 5000 };`, "src/lib/probe.ts");
  it("leaves code outside the browser tests alone", () => {
    expect(rulesHit(appCode)).toEqual([]);
  });
});
