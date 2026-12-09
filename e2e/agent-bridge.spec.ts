import type { Page } from "@playwright/test";
import * as z from "zod/mini";

import { checkEveryRoute } from "./every-page";
import { expect, test } from "./fixtures";
import { callTool, openWithWebMcp } from "./web-mcp";

const snapshotEntry = z.object({
  ref: z.string(),
  component: z.string(),
  label: z.optional(z.string()),
  row: z.optional(z.string()),
  section: z.optional(z.string()),
  offPage: z.optional(z.boolean()),
  actions: z.array(z.string()),
});
const snapshotResult = z.array(snapshotEntry);
type SnapshotEntry = z.infer<typeof snapshotEntry>;

const interactiveControlSelector =
  "button, input:not([type=hidden]), select, textarea, [role=tablist], [role=combobox], [role=switch], [role=checkbox], [role=radio], [role=slider]";

function foldLabel(text: string) {
  return text
    .normalize("NFKD")
    .replaceAll(/\p{Mn}/gu, "")
    .toLowerCase()
    .trim()
    .replaceAll(/\s+/g, " ");
}

function controlKey(entry: SnapshotEntry) {
  const label = entry.label?.trim() ?? "";
  return [entry.section, entry.row, foldLabel(label)].filter(Boolean).join(" > ");
}

function unnamedControls(controls: SnapshotEntry[]) {
  return controls
    .filter(({ label }) => (label?.trim() ?? "") === "")
    .map(({ component, ref }) => `${component} (${ref})`);
}

function duplicateControlNames(controls: SnapshotEntry[]) {
  const counts = new Map<string, number>();
  for (const control of controls) {
    if ((control.label?.trim() ?? "") === "") continue;
    const key = controlKey(control);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key);
}

async function settledSnapshot(page: Page) {
  const hasControl = (await page.locator(interactiveControlSelector).count()) > 0;
  await expect
    .poll(async () => {
      const entries = snapshotResult.parse(await callTool(page, "snapshot", {}));
      return !hasControl || entries.length > 0;
    })
    .toBe(true);
  return snapshotResult.parse(await callTool(page, "snapshot", {}));
}

test("every page gives each interactive WebMCP control a unique accessible name", async ({
  context,
}) => {
  await checkEveryRoute(context, async ({ path }) => {
    const page = await context.newPage();
    await openWithWebMcp(page, path);
    const controls = (await settledSnapshot(page)).filter(
      ({ component, offPage, actions }) => component !== "more" && !offPage && actions.length > 0,
    );
    await page.close();

    expect(
      unnamedControls(controls),
      "Give every interactive UI SDK control visible text or an aria-label so a browser agent and screen reader can name it",
    ).toEqual([]);
    expect(
      duplicateControlNames(controls),
      "Give controls that do different things distinct accessible names (or distinct labelled sections) so a WebMCP step by name is not ambiguous",
    ).toEqual([]);
  });
});

test("a browser agent finds the theme switch and presses it through WebMCP", async ({ page }) => {
  await openWithWebMcp(page, "/");

  await expect
    .poll(() => callTool(page, "snapshot", {}))
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          component: "button",
          label: "Switch to dark theme",
          actions: ["press"],
        }),
      ]),
    );

  expect(
    await callTool(page, "act", { steps: [{ ref: "Switch to dark theme", action: "press" }] }),
  ).toMatchObject({ ok: true });
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
});

test("a browser without WebMCP never downloads the agent bridge", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (request) => requested.push(new URL(request.url()).pathname));
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();

  expect(requested.filter((path) => path.includes("agent-bridge"))).toEqual([]);
});
