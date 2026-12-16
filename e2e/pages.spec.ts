import { createHash } from "node:crypto";

import type { APIRequestContext } from "@playwright/test";

import { axeViolations } from "./accessibility";
import { appOrigin, evidence } from "./environment";
import { checkEveryPage, checkEveryRoute, pageRoutes } from "./every-page";
import { firstLoadDownloads } from "./first-load";
import { expect, test } from "./fixtures";
import { chromePaintedBackground } from "./page-colors";
import { structuredData } from "./structured-data";
import { offerWebMcp } from "./web-mcp";

const firstLoadBudgets = [
  {
    kind: "JavaScript",
    bytes: 160_000,
    toShrink: "Load components the first view does not render with lazy()",
  },
  { kind: "CSS", bytes: 20_000, toShrink: "Remove the styles and imports no page uses" },
];

const agentBridgeBudget = 20_000;

function scriptBytes(downloads: Awaited<ReturnType<typeof firstLoadDownloads>>) {
  return downloads
    .filter(({ kind }) => kind === "JavaScript")
    .reduce((sum, { bytes }) => sum + bytes, 0);
}

const pagesWithALargerBudget: {
  path: string;
  kind: "JavaScript" | "CSS";
  bytes: number;
  why: string;
}[] = [
  {
    path: "/",
    kind: "JavaScript",
    bytes: 170_000,
    why: "The landing page in src/demo/ plays every section in its first view and sits within 1 kB of the shared limit, so the first route an app adds would trip it. Removing the demo removes this entry.",
  },
];

function budgetFor(path: string, kind: string, sharedBytes: number) {
  const larger = pagesWithALargerBudget.find((page) => page.path === path && page.kind === kind);
  if (!larger) return sharedBytes;
  expect(larger.why.trim(), `Explain why ${path} needs a larger ${kind} budget`).not.toBe("");
  return larger.bytes;
}

function kilobytes(bytes: number) {
  return `${(bytes / 1000).toFixed(1)} kB`;
}

async function sitemapPaths(request: APIRequestContext) {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const locations = sitemap.match(/(?<=<loc>)[^<]+(?=<\/loc>)/g) ?? [];
  return locations.map((location) => new URL(location).pathname);
}

test("every page renders one main landmark that the skip link reaches", async ({ context }) => {
  await checkEveryPage(context, async (page) => {
    await expect(page.getByRole("main")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main:target")).toBeVisible();
  });
});

const smallestTextIosLeavesUnzoomed = 16;

test.describe(() => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

  test("every page fits a phone without horizontal scrolling or zoom on focus", async ({
    context,
  }) => {
    await checkEveryPage(context, async (page) => {
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect.soft(scrollWidth, "The page scrolls sideways").toBeLessThanOrEqual(clientWidth);

      const small = await page
        .locator(
          "input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea",
        )
        .evaluateAll(
          (fields, smallest) =>
            fields
              .filter((field) => Number.parseFloat(getComputedStyle(field).fontSize) < smallest)
              .map((field) => field.getAttribute("aria-label") || field.id || field.tagName),
          smallestTextIosLeavesUnzoomed,
        );

      expect(small, "Set these fields in text-m or larger, at least 16px").toEqual([]);
    });
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in the ${colorScheme} scheme`, () => {
    // why: Axe samples colors mid-animation, so reduced motion renders the settled page.
    test.use({ colorScheme, reducedMotion: "reduce" });

    test("every page passes WCAG checks and matches its browser chrome", async ({ context }) => {
      await checkEveryPage(context, async (page) => {
        await chromePaintedBackground(page);
        expect(await axeViolations(page)).toEqual([]);
      });
    });
  });
}

test("canonical links and structured data agree on the page URL without the query", async ({
  context,
}) => {
  await checkEveryPage(
    context,
    async (page, { path }) => {
      const canonical = new URL(path, appOrigin).href;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
      const blocks = await structuredData(page);
      expect(path !== "/" || blocks.length > 0, "The home page describes the site").toBe(true);
      for (const data of blocks) expect(JSON.stringify(data)).toContain(JSON.stringify(canonical));
    },
    { search: "?utm_source=newsletter" },
  );
});

test("every page offers a Markdown version, and llms.txt lists the listed ones", async ({
  context,
  request,
}) => {
  const llms = await (await request.get("/llms.txt")).text();
  await checkEveryPage(context, async (page, { path, listed }) => {
    const alternate = page.locator('link[rel="alternate"][type="text/markdown"]');
    await expect(alternate).toHaveCount(1);
    const markdownUrl = new URL(String(await alternate.getAttribute("href")));

    expect(markdownUrl.origin).toBe(appOrigin);
    const markdown = await request.get(markdownUrl.pathname);
    await expect(markdown).toBeOK();
    expect(markdown.headers()["content-type"]).toContain("text/markdown");
    expect(llms.includes(`(${markdownUrl.href})`), "llms.txt lists the page if it is listed").toBe(
      listed,
    );

    const text = await markdown.text();
    const heading = await page.getByRole("heading", { level: 1 }).textContent();
    expect(text.split("\n")[0], "The Markdown starts with the page's heading").toBe(`# ${heading}`);
    const negotiated = await request.get(path, { headers: { accept: "text/markdown" } });
    expect(await negotiated.text(), "Asking the page for Markdown serves the same text").toBe(text);
  });
});

test("the sitemap lists exactly the listed pages", async ({ context, request }) => {
  const listedPaths = (await pageRoutes(context))
    .filter(({ listed }) => listed)
    .map(({ path }) => path);
  expect((await sitemapPaths(request)).toSorted()).toEqual(listedPaths.toSorted());
});

test("every page shares an image of the type, size, and version it declares", async ({
  context,
  request,
}) => {
  await checkEveryPage(context, async (page) => {
    const imageUrl = new URL(
      String(await page.locator('meta[property="og:image"]').getAttribute("content")),
    );

    expect(imageUrl.origin).toBe(appOrigin);
    const image = await request.get(imageUrl.pathname);
    await expect(image).toBeOK();
    const png = await image.body();
    expect(png.toString("latin1", 12, 16), "The image is a PNG").toBe("IHDR");
    await expect(page.locator('meta[property="og:image:type"]')).toHaveAttribute(
      "content",
      "image/png",
    );
    expect(
      imageUrl.searchParams.get("v"),
      `${imageUrl.pathname} has a version that is the first 12 characters of its SHA-256, so a changed image gets a new URL`,
    ).toBe(createHash("sha256").update(png).digest("hex").slice(0, 12));
    await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
      "content",
      String(png.readUInt32BE(16)),
    );
    await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute(
      "content",
      String(png.readUInt32BE(20)),
    );
  });
});

test(
  "first loads stay within the Brotli CSS, JavaScript and optional WebMCP budgets",
  { tag: "@perf" },
  async ({ baseURL, browser, context }) => {
    await checkEveryRoute(context, async ({ path }) => {
      const url = new URL(path, baseURL).href;
      const [downloads, withBridge] = await Promise.all([
        firstLoadDownloads(browser, url, { capture: evidence === "run" || evidence === "perf" }),
        firstLoadDownloads(browser, url, { prepare: offerWebMcp }),
      ]);

      for (const { kind, bytes: sharedBudget, toShrink } of firstLoadBudgets) {
        const budget = budgetFor(path, kind, sharedBudget);
        const ofKind = downloads
          .filter((asset) => asset.kind === kind)
          .toSorted((heavier, lighter) => lighter.bytes - heavier.bytes);
        expect(ofKind, `${path} downloads ${kind} the app serves`).not.toEqual([]);
        const total = ofKind.reduce((sum, { bytes }) => sum + bytes, 0);
        const largest = ofKind
          .slice(0, 3)
          .map((asset) => `${asset.file} ${kilobytes(asset.bytes)}`)
          .join(", ");

        expect(
          total,
          `A first visit to ${path} loads ${kilobytes(total)} of ${kind} after Brotli compression, over the ${kilobytes(budget)} budget in e2e/pages.spec.ts. The largest files are ${largest}. ${toShrink}. If the first view needs what it loads, give this page its own budget and the reason in pagesWithALargerBudget, and leave the limit for other pages alone.`,
        ).toBeLessThanOrEqual(budget);
      }

      const added = scriptBytes(withBridge) - scriptBytes(downloads);
      expect(
        added,
        `${path} loads the agent bridge when the browser offers WebMCP`,
      ).toBeGreaterThan(0);
      expect(
        added,
        `In a browser that offers WebMCP, ${path} loads ${kilobytes(added)} more Brotli-compressed JavaScript, over the ${kilobytes(agentBridgeBudget)} the agent bridge is allowed in e2e/pages.spec.ts. src/lib/agent-bridge.ts should import only createAgent and registerTools.`,
      ).toBeLessThanOrEqual(agentBridgeBudget);
    });
  },
);

test("the main content and its visible headings render before hydration", async ({
  browser,
  context,
  baseURL,
}) => {
  const server = await browser.newContext({ javaScriptEnabled: false });
  try {
    await checkEveryRoute(context, async ({ path }) => {
      const page = await server.newPage();
      await page.goto(new URL(path, baseURL).href);
      const main = page.getByRole("main");
      await expect(main).toBeVisible();
      const transparent = await main.evaluate((element) =>
        [element, ...element.querySelectorAll("h1, h2, h3, h4, h5, h6")]
          .filter(
            (node) =>
              node.checkVisibility({ visibilityProperty: true }) &&
              !node.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
          )
          .map((node) => (node.tagName === "MAIN" ? "main" : node.textContent?.slice(0, 80))),
      );
      expect(
        transparent,
        "Render the settled state on the server. Start reveal animations after hydration.",
      ).toEqual([]);
      await page.close();
    });
  } finally {
    await server.close();
  }
});
