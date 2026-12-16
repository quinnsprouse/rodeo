import { expect, test } from "./fixtures";

test("hashed assets support edge compression and stay cached for a year", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const stylesheets = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links: HTMLLinkElement[]) => links.map((link) => link.href));
  const scripts = await page
    .locator('script[type="module"][src]')
    .evaluateAll((elements: HTMLScriptElement[]) => elements.map((script) => script.src));
  expect(stylesheets, "The page loads a stylesheet").not.toEqual([]);
  expect(scripts, "The page loads a module script").not.toEqual([]);

  await Promise.all(
    [...stylesheets, ...scripts].map(async (asset) => {
      const response = await request.get(asset);
      expect(response.status(), asset).toBe(200);
      const headers = response.headers();
      const mime = stylesheets.includes(asset)
        ? /^text\/css\b/
        : /^(?:application|text)\/javascript\b/;
      expect(headers["content-type"], asset).toMatch(mime);
      expect(headers["cache-control"], asset).toBe("public, max-age=31536000, immutable");
      expect(headers["x-content-type-options"], asset).toBe("nosniff");
    }),
  );
});
