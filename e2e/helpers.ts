import { AxeBuilder } from "@axe-core/playwright";
import type { BrowserContext, Page } from "@playwright/test";

import { expect } from "./fixtures";

export interface PageRoute {
  path: string;
  listed: boolean;
}

interface BrowserRoute {
  options: {
    component?: unknown;
    staticData?: { page?: { listed: boolean; examplePath?: string } };
  };
}

interface BrowserRouter {
  routesByPath: Record<string, BrowserRoute>;
  getMatchedRoutes: (path: string) => [unknown, unknown, BrowserRoute | undefined];
}

function routesInBrowser() {
  const browser: Window & { __TSR_ROUTER__?: BrowserRouter } = window;
  const router = Reflect.get(browser, "__TSR_ROUTER__");
  if (!router) throw new Error("The router has not registered its routes.");
  const pages: PageRoute[] = [];
  for (const [pattern, route] of Object.entries(router.routesByPath)) {
    const { component, staticData } = route.options;
    if (component === undefined) continue;
    const page = staticData?.page;
    if (!page || typeof page.listed !== "boolean") {
      throw new Error(`Declare staticData.page with title, description and listed for ${pattern}.`);
    }
    const path = pattern.includes("$") ? page.examplePath : pattern;
    if (!path || router.getMatchedRoutes(path)[2] !== route) {
      throw new Error(
        `Set staticData.page.examplePath to a URL that matches ${pattern}. Received ${path}.`,
      );
    }
    pages.push({ path, listed: page.listed });
  }
  return pages;
}

let workerRoutes: readonly PageRoute[] | undefined;

export async function pageRoutes(context: BrowserContext): Promise<readonly PageRoute[]> {
  if (workerRoutes) return workerRoutes;
  const page = await context.newPage();
  await page.goto("/");
  await page.waitForFunction(() => Reflect.has(window, "__TSR_ROUTER__"));
  const pages = await page.evaluate(routesInBrowser);
  await page.close();
  expect(
    pages.map(({ path }) => path),
    "The router knows the home page",
  ).toContain("/");
  workerRoutes = pages;
  return pages;
}

export async function structuredData(page: Page) {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.map((block): unknown => JSON.parse(block));
}

const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  return results.violations.map(({ id, help, nodes }) => ({
    id,
    help,
    targets: nodes.map((node) => node.target.join(" ")),
  }));
}

export function pageColors(page: Page) {
  return page.evaluate(() => {
    const painter = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    function painted(color: string) {
      if (!painter || !CSS.supports("color", color)) return `not a color: ${color}`;
      painter.clearRect(0, 0, 1, 1);
      painter.fillStyle = color;
      painter.fillRect(0, 0, 1, 1);
      return painter.getImageData(0, 0, 1, 1).data.join(",");
    }
    const themeColor = document.querySelector('meta[name="theme-color"]')?.getAttribute("content");
    return {
      chrome: painted(themeColor ?? ""),
      background: painted(getComputedStyle(document.body).backgroundColor),
    };
  });
}

export async function chromePaintedBackground(page: Page) {
  await expect
    .poll(
      async () => {
        const { chrome, background } = await pageColors(page);
        return chrome === background;
      },
      { message: "theme-color paints the body background" },
    )
    .toBe(true);
  return (await pageColors(page)).background;
}

export function brightness(color: string) {
  return color
    .split(",")
    .slice(0, 3)
    .reduce((sum, channel) => sum + Number(channel), 0);
}
