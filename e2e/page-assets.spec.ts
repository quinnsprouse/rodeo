import { checkEveryPage } from "./every-page";
import { expect, test } from "./fixtures";

test("pages serve local fonts and styles, reserve image space and protect external scripts", async ({
  context,
}) => {
  await checkEveryPage(context, async (page, route, response) => {
    await page.evaluate(() => document.fonts.ready);
    const elsewhere = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((entry): entry is PerformanceResourceTiming => "initiatorType" in entry)
        .filter(({ initiatorType }) => initiatorType === "css" || initiatorType === "link")
        .map(({ name }) => name)
        .filter((url) => new URL(url).origin !== location.origin),
    );

    expect
      .soft(
        elsewhere,
        "Serve fonts and styles from the app. Add a font to scripts/fonts/config.json and run `npm run fonts`, which cuts it to the characters the pages use",
      )
      .toEqual([]);

    const unsized = await page
      .locator("img")
      .evaluateAll((images) =>
        images
          .filter((image) => !image.hasAttribute("width") || !image.hasAttribute("height"))
          .map((image) => image.getAttribute("src")),
      );

    expect
      .soft(unsized, "Give each image a width and height so the page does not shift")
      .toEqual([]);

    const external = await page.evaluate(() =>
      Array.from(document.scripts, (script) => script.src).filter(
        (src) => src !== "" && new URL(src).origin !== location.origin,
      ),
    );
    const policy = response.headers()["content-security-policy"] ?? "";
    const protectedScripts = /(?:^|;)\s*script-src\s+[^;]*'nonce-[^']+'/.test(policy);
    expect
      .soft(
        protectedScripts ? [] : external,
        `Serve scripts locally on ${route.path} or configure script-src with a per-response nonce shared by the hydration and inline measurement scripts.`,
      )
      .toEqual([]);
  });
});
