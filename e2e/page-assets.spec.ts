import { checkEveryPage } from "./every-page";
import { expect, test } from "./fixtures";

const smallestTextIosLeavesUnzoomed = 16;

test("every page loads its fonts and stylesheets from its own origin", async ({ context }) => {
  await checkEveryPage(context, async (page) => {
    await page.evaluate(() => document.fonts.ready);
    const elsewhere = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((entry): entry is PerformanceResourceTiming => "initiatorType" in entry)
        .filter(({ initiatorType }) => initiatorType === "css" || initiatorType === "link")
        .map(({ name }) => name)
        .filter((url) => new URL(url).origin !== location.origin),
    );

    expect(
      elsewhere,
      "Serve fonts and styles from the app. Add a font to scripts/fonts/config.json and run `npm run fonts`, which cuts it to the characters the pages use",
    ).toEqual([]);
  });
});

test("every text field is large enough that iOS does not zoom in on focus", async ({ context }) => {
  await checkEveryPage(context, async (page) => {
    const small = await page
      .locator("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea")
      .evaluateAll(
        (fields, smallest) =>
          fields
            .filter((field) => Number.parseFloat(getComputedStyle(field).fontSize) < smallest)
            .map((field) => field.getAttribute("aria-label") ?? field.id ?? field.tagName),
        smallestTextIosLeavesUnzoomed,
      );

    expect(small, "Set these fields in text-m or larger, at least 16px").toEqual([]);
  });
});

test("every image reserves its space with a width and a height", async ({ context }) => {
  await checkEveryPage(context, async (page) => {
    const unsized = await page
      .locator("img")
      .evaluateAll((images) =>
        images
          .filter((image) => !image.hasAttribute("width") || !image.hasAttribute("height"))
          .map((image) => image.getAttribute("src")),
      );

    expect(unsized, "Give each image a width and height so the page does not shift").toEqual([]);
  });
});

test("pages loading third-party scripts set a nonce policy", async ({ context }) => {
  await checkEveryPage(context, async (page, route, response) => {
    const external = await page.evaluate(() =>
      Array.from(document.scripts, (script) => script.src).filter(
        (src) => src !== "" && new URL(src).origin !== location.origin,
      ),
    );
    const policy = response.headers()["content-security-policy"] ?? "";
    const protectedScripts = /(?:^|;)\s*script-src\s+[^;]*'nonce-[^']+'/.test(policy);
    expect(
      protectedScripts ? [] : external,
      `Serve scripts locally on ${route.path} or configure script-src with a per-response nonce shared by the hydration and inline measurement scripts.`,
    ).toEqual([]);
  });
});
