import type { BrowserContext, Page, Response } from "@playwright/test";

import { expect, test } from "./fixtures";
import { pageRoutes, type PageRoute } from "./helpers";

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
