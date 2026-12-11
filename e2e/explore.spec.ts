import type { Page } from "@playwright/test";

import { exploration } from "#tooling/exploration";

import { checkEveryPage } from "./every-page";
import { expect, test } from "./fixtures";

const actions = {
  phone: (page: Page) => page.setViewportSize({ width: 390, height: 844 }),
  tablet: (page: Page) => page.setViewportSize({ width: 768, height: 1024 }),
  desktop: (page: Page) => page.setViewportSize({ width: 1280, height: 800 }),
  dark: (page: Page) => page.emulateMedia({ colorScheme: "dark" }),
  light: (page: Page) => page.emulateMedia({ colorScheme: "light" }),
  reduce: (page: Page) => page.emulateMedia({ reducedMotion: "reduce" }),
  animate: (page: Page) => page.emulateMedia({ reducedMotion: "no-preference" }),
  forward: (page: Page) => page.keyboard.press("Tab"),
  backward: (page: Page) => page.keyboard.press("Shift+Tab"),
  escape: (page: Page) => page.keyboard.press("Escape"),
  bottom: (page: Page) => page.keyboard.press("End"),
  top: (page: Page) => page.keyboard.press("Home"),
};

function itinerary(seed: number, steps: number) {
  const choices = Object.entries(actions);
  let deck: typeof choices = [];
  let state = seed;
  return Array.from({ length: steps }, () => {
    if (!deck.length) deck = [...choices];
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const [action] = deck.splice(Math.floor((state / 2 ** 32) * deck.length), 1);
    if (!action) throw new Error("Add at least one exploration action.");
    return action;
  });
}

function overflow() {
  return document.documentElement.scrollWidth - document.documentElement.clientWidth;
}

const { seed, steps } = exploration(process.env.RODEO_SEED, process.env.RODEO_STEPS);
const replay = `npm run verify -- explore --seed ${seed} --steps ${steps}`;

test(
  `every page stays readable as the viewport, keyboard and preferences change (seed ${seed}, ${steps} steps)`,
  { tag: "@explore" },
  async ({ context }) => {
    const routePlan = itinerary(seed, steps);
    await checkEveryPage(context, async (page, { path }) => {
      const main = page.getByRole("main");
      await routePlan.reduce(async (previous, [name, act], index) => {
        await previous;
        await test.step(`${index + 1}. ${name}`, async () => {
          await act(page);
          const message = `${path}, step ${index + 1} (${name}). Replay with ${replay}`;
          await expect(main, message).toBeVisible();
          await expect.poll(() => page.evaluate(overflow), { message }).toBeLessThanOrEqual(0);
        });
      }, Promise.resolve());
    });
  },
);
