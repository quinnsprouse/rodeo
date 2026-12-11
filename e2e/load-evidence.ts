import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { test } from "./fixtures";

function initialWork() {
  const observer = new PerformanceObserver(() => undefined);
  function entries(type: string) {
    observer.observe({ type, buffered: true });
    const records = observer.takeRecords();
    observer.disconnect();
    return records;
  }

  const paint = performance.getEntriesByName("first-contentful-paint")[0];
  const shifts = entries("layout-shift").filter(
    (entry) => "hadRecentInput" in entry && !entry.hadRecentInput,
  );
  const [navigation] = performance.getEntriesByType("navigation");
  const timing = navigation instanceof PerformanceNavigationTiming ? navigation : undefined;
  return {
    firstByteMs: timing ? Math.round(timing.responseStart) : null,
    firstContentfulPaintMs: paint ? Math.round(paint.startTime) : null,
    longTaskMs: Math.round(entries("longtask").reduce((sum, task) => sum + task.duration, 0)),
    layoutShifts: shifts.length,
  };
}

export async function recordLoad(page: Page, downloads: { kind: string; bytes: number }[]) {
  const path = new URL(page.url()).pathname;
  const measurements = await page.evaluate(initialWork);
  const total = (kind: string) =>
    downloads.filter((asset) => asset.kind === kind).reduce((sum, file) => sum + file.bytes, 0);
  const metrics = { jsBytes: total("JavaScript"), cssBytes: total("CSS"), ...measurements };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.getByRole("main").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const image = await page.screenshot({ animations: "disabled", fullPage: true });
  const digest = createHash("sha256").update(image).digest("hex");
  const screenshot = join(test.info().project.outputDir, `${digest}.png`);
  await writeFile(screenshot, image);
  await test.info().attach("first-load", {
    body: JSON.stringify({ path, metrics, digest }),
    contentType: "application/json",
  });
}
