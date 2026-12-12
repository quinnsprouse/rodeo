import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { brightness, chromePaintedBackground, pageColors } from "./page-colors";

async function changeSystemScheme(page: Page, colorScheme: "light" | "dark") {
  const listener = await page.evaluateHandle((query) => {
    const change = new Promise<void>((resolve) => {
      matchMedia(query).addEventListener("change", () => resolve(), { once: true });
    });
    return { change };
  }, `(prefers-color-scheme: ${colorScheme})`);
  await page.emulateMedia({ colorScheme });
  await listener.evaluate(({ change }) => change);
}

async function backgroundChangesFrom(page: Page, before: string) {
  await expect.poll(async () => (await pageColors(page)).background).not.toBe(before);
  return chromePaintedBackground(page);
}

test("a first visit follows the system theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const dark = await chromePaintedBackground(page);

  await changeSystemScheme(page, "light");
  const light = await backgroundChangesFrom(page, dark);
  expect(brightness(light), "The light theme is brighter than the dark theme").toBeGreaterThan(
    brightness(dark),
  );
});

test("the theme toggle repaints the page and the browser chrome, and a reload keeps it", async ({
  page,
}) => {
  await page.goto("/");
  const system = await chromePaintedBackground(page);

  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  const chosen = await backgroundChangesFrom(page, system);
  expect(brightness(chosen)).toBeLessThan(brightness(system));

  await page.reload();
  expect(await chromePaintedBackground(page)).toBe(chosen);
});

test(
  "a second switch before the first finishes leaves a working switch",
  { tag: "@explore" },
  async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: /^Switch to (dark|light) theme$/ });
    await toggle.click();
    await expect(toggle).toHaveAccessibleName("Switch to light theme");

    await toggle.evaluate((button: HTMLElement) => {
      button.click();
      button.click();
    });

    await expect(toggle).toHaveAccessibleName("Switch to dark theme");
    await toggle.click();
    await expect(toggle).toHaveAccessibleName("Switch to light theme");
  },
);

test.describe("when the click sound cannot load", () => {
  test.use({ expectedBrowserErrors: [/Failed to load resource/] });

  test("the theme still switches, without an error", async ({ page }) => {
    await page.route("**/sounds/click.wav", (route) => route.abort());
    await page.goto("/");
    const system = await chromePaintedBackground(page);

    await page.getByRole("button", { name: "Switch to dark theme" }).click();

    const chosen = await backgroundChangesFrom(page, system);
    expect(brightness(chosen)).toBeLessThan(brightness(system));
  });
});

test("a chosen theme overrides the system theme, after a reload and a system change", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const system = await chromePaintedBackground(page);
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  const chosen = await backgroundChangesFrom(page, system);

  await page.reload();
  expect(await chromePaintedBackground(page)).toBe(chosen);
  await changeSystemScheme(page, "light");
  await changeSystemScheme(page, "dark");
  expect(await chromePaintedBackground(page)).toBe(chosen);
  await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
});

test("switching back to the system's theme follows the system again", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const dark = await chromePaintedBackground(page);
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await backgroundChangesFrom(page, dark);

  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect.poll(async () => (await pageColors(page)).background).toBe(dark);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute("content", "light dark");

  await changeSystemScheme(page, "light");
  const light = await backgroundChangesFrom(page, dark);
  expect(brightness(light)).toBeGreaterThan(brightness(dark));
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the page follows the system theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    const dark = (await pageColors(page)).background;

    await page.emulateMedia({ colorScheme: "light" });
    await expect
      .poll(async () => brightness((await pageColors(page)).background))
      .toBeGreaterThan(brightness(dark));
  });
});

test("the theme toggle works when storage access is denied", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage denied", "SecurityError");
      },
    });
  });
  await page.goto("/");
  const before = await chromePaintedBackground(page);
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  const chosen = await backgroundChangesFrom(page, before);
  expect(brightness(chosen)).toBeLessThan(brightness(before));
});
