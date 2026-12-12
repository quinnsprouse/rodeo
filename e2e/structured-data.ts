import type { Page } from "@playwright/test";

export async function structuredData(page: Page) {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.map((block): unknown => JSON.parse(block));
}
