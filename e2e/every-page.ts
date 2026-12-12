import type { BrowserContext, Page, Response } from "@playwright/test";

import { expect, test } from "./fixtures";

interface PageRoute {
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

type PageCheck = (page: Page, route: PageRoute, response: Response) => Promise<void>;

async function checkPage(
  context: BrowserContext,
  route: PageRoute,
  check: PageCheck,
  search: string,
) {
  const page = await context.newPage();
  const response = await page.goto(`${route.path}${search}`);
  if (!response) throw new Error(`No response for ${route.path}`);
  expect(response.status()).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();
  await check(page, route, response);
  await page.close();
}

export async function checkEveryRoute(
  context: BrowserContext,
  check: (route: PageRoute) => Promise<void>,
) {
  const routes = await pageRoutes(context);
  const outcomes = await Promise.allSettled(
    routes.map((route) => test.step(route.path, () => check(route))),
  );
  const failedPaths = routes
    .filter((_, index) => outcomes[index]?.status === "rejected")
    .map(({ path }) => path);
  const firstFailure = outcomes.find(
    (outcome): outcome is PromiseRejectedResult => outcome.status === "rejected",
  );
  if (firstFailure) {
    throw new Error(`Failed on ${failedPaths.join(", ")}`, { cause: firstFailure.reason });
  }
}

export function checkEveryPage(context: BrowserContext, check: PageCheck, { search = "" } = {}) {
  return checkEveryRoute(context, (route) => checkPage(context, route, check, search));
}
