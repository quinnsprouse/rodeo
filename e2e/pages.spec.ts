import { createHash } from "node:crypto";

import type { APIRequestContext } from "@playwright/test";

import { appOrigin } from "./environment";
import { checkEveryPage, checkEveryRoute } from "./every-page";
import { firstLoadDownloads } from "./first-load";
import { expect, test } from "./fixtures";
import { axeViolations, pageColors, pageRoutes, structuredData } from "./helpers";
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

test.describe(() => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

  test("every page fits a 390px screen once its motion settles", async ({ context }) => {
    await checkEveryPage(context, async (page) => {
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth, "The page scrolls sideways").toBeLessThanOrEqual(clientWidth);
    });
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in the ${colorScheme} scheme`, () => {
    // why: Axe samples colors mid-animation, so reduced motion renders the settled page.
    test.use({ colorScheme, reducedMotion: "reduce" });

    test("every page has no WCAG violations", async ({ context }) => {
      await checkEveryPage(context, async (page) => {
        expect(await axeViolations(page)).toEqual([]);
      });
    });

    test("every page paints the browser chrome with its background", async ({ context }) => {
      await checkEveryPage(context, async (page) => {
        const { background } = await pageColors(page);
        await expect
          .poll(async () => (await pageColors(page)).chrome, {
            message: "theme-color paints the body background",
          })
          .toBe(background);
      });
    });
  });
}

test("every page names its canonical URL from the configured origin, without the query", async ({
  context,
}) => {
  await checkEveryPage(
    context,
    async (page, { path }) => {
      const canonical = new URL(path, appOrigin).href;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
    },
    { search: "?utm_source=newsletter" },
  );
});

test("every page's structured data parses and names the page's canonical URL", async ({
  context,
}) => {
  const described: string[] = [];
  await checkEveryPage(context, async (page, { path }) => {
    const canonical = JSON.stringify(new URL(path, appOrigin).href);
    for (const data of await structuredData(page)) {
      expect(JSON.stringify(data)).toContain(canonical);
      described.push(path);
    }
  });
  expect(described, "The home page describes the site").toContain("/");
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

test("every page's first load stays within its JavaScript and CSS budgets", async ({
  baseURL,
  browser,
  context,
}) => {
  await checkEveryRoute(context, async ({ path }) => {
    const downloads = await firstLoadDownloads(browser, new URL(path, baseURL).href);
    expect(downloads, `${path} downloads JavaScript or CSS the app serves`).not.toEqual([]);

    for (const { kind, bytes: sharedBudget, toShrink } of firstLoadBudgets) {
      const budget = budgetFor(path, kind, sharedBudget);
      const ofKind = downloads
        .filter((asset) => asset.kind === kind)
        .toSorted((heavier, lighter) => lighter.bytes - heavier.bytes);
      const total = ofKind.reduce((sum, { bytes }) => sum + bytes, 0);
      const largest = ofKind
        .slice(0, 3)
        .map((asset) => `${asset.file} ${kilobytes(asset.bytes)}`)
        .join(", ");

      expect(
        total,
        `A first visit to ${path} downloads ${kilobytes(total)} of ${kind}, over the ${kilobytes(budget)} budget in e2e/pages.spec.ts. The largest files are ${largest}. ${toShrink}. If the first view needs what it loads, give this page its own budget and the reason in pagesWithALargerBudget, and leave the limit for other pages alone.`,
      ).toBeLessThanOrEqual(budget);
    }
  });
});

test("a browser that offers WebMCP downloads only the agent bridge on top of a first load", async ({
  baseURL,
  browser,
  context,
}) => {
  await checkEveryRoute(context, async ({ path }) => {
    const url = new URL(path, baseURL).href;
    const added =
      scriptBytes(await firstLoadDownloads(browser, url, offerWebMcp)) -
      scriptBytes(await firstLoadDownloads(browser, url));

    expect(added, `${path} loads the agent bridge when the browser offers WebMCP`).toBeGreaterThan(
      0,
    );
    expect(
      added,
      `In a browser that offers WebMCP, ${path} downloads ${kilobytes(added)} more JavaScript, over the ${kilobytes(agentBridgeBudget)} the agent bridge is allowed in e2e/pages.spec.ts. src/lib/agent-bridge.ts should import only createAgent and registerTools.`,
    ).toBeLessThanOrEqual(agentBridgeBudget);
  });
});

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
