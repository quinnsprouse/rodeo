import type { Page } from "@playwright/test";

import { useCapture } from "./capture";
import { appOrigin as origin } from "./environment";
import { expect, test } from "./fixtures";
import { structuredData } from "./structured-data";
import { callTool, openWithWebMcp } from "./web-mcp";

test.describe("recording the check schedule", () => {
  test.describe.configure({ mode: "default" });
  const { captureWith } = useCapture();
  const tabs = 'role=tablist[name="When Rodeo checks"s]';

  test("the check tabs fit on one line down to 320 CSS pixels", async () => {
    const { stdout } = await captureWith("/", "--of", tabs, "--responsive", "320:390", "--json");
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      ok: true,
      variants: [{ responsive: { from: 320, to: 390, intervals: [] } }],
    });
  });

  test("records both checkpoints in order across sizes and color schemes", async () => {
    const sizes = ["320x720", "333x720", "334x720", "mobile", "desktop"];
    const { stdout } = await captureWith(
      "/",
      "--viewport",
      sizes.join(","),
      "--scheme",
      "both",
      "--of",
      tabs,
      "--shot",
      "before",
      "--click",
      'role=tab[name="Every push"s]',
      "--expect",
      'role=tab[name="Every push"s][selected=true]',
      "--expect",
      'role=tabpanel[name="Every push"s] >> text=Unused export: formatPrice',
      "--save",
      "push",
      "--json",
    );
    const result: unknown = JSON.parse(stdout);
    const png = expect.stringMatching(/\.png$/);
    const variants = sizes.flatMap((size) =>
      ["light", "dark"].map((scheme) => ({ label: size + " " + scheme, files: [png, png] })),
    );
    expect(result).toMatchObject({ ok: true, saved: "push", variants });
  });

  test("keeps the tabs in frame when the router restores the page scroll", async () => {
    const { stdout } = await captureWith(
      "/",
      "--of",
      tabs,
      "--click",
      'role=tab[name="Every pull request"]',
      "--expect",
      'role=tab[name="Every pull request"][selected=true]',
      "--frames",
      "0,100,350",
      "--diagnose",
      "--json",
    );
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      ok: true,
      variants: [{ frames: { cropped: true }, diagnose: { routing: false } }],
    });
  });
});

function chip(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

test("swap chips show the next example when clicked", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await chip(page, "edit").click();
  await expect(chip(page, "commit")).toBeVisible();
  await chip(page, "commit").click();
  await expect(chip(page, "push")).toBeVisible();
  await chip(page, "push").click();
  await expect(chip(page, "edit")).toBeVisible();
  await chip(page, "stray comments").click();
  await expect(chip(page, "dead code")).toBeVisible();
  await chip(page, "Claude Code").click();
  await expect(chip(page, "Codex")).toBeVisible();
});

async function openWithClockStopped(page: Page) {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
}

test(
  "a focused chip holds its label after the pointer leaves",
  { tag: "@explore" },
  async ({ page }) => {
    await openWithClockStopped(page);
    await chip(page, "edit").click();
    await page.getByRole("heading", { level: 1 }).hover();
    await page.clock.runFor(6000);
    await expect(chip(page, "commit")).toBeFocused();

    await chip(page, "Copy the install command").focus();
    await page.clock.runFor(6000);
    await expect(chip(page, "push")).toBeVisible();
  },
);

test(
  "a hovered chip holds its label after focus moves away",
  { tag: "@explore" },
  async ({ page }) => {
    await openWithClockStopped(page);
    await chip(page, "edit").click();
    await chip(page, "Copy the install command").focus();
    await page.clock.runFor(6000);
    await expect(chip(page, "commit")).toBeVisible();

    await page.getByRole("heading", { level: 1 }).hover();
    await page.clock.runFor(6000);
    await expect(chip(page, "push")).toBeVisible();
  },
);

test("the pause button holds the swap chips until play is pressed", async ({ page }) => {
  await openWithClockStopped(page);
  await page.getByRole("button", { name: "Pause animations" }).click();
  await page.clock.runFor(6000);
  await expect(chip(page, "edit")).toBeVisible();

  await page.getByRole("button", { name: "Play animations" }).click();
  await page.clock.runFor(1000);
  await expect(chip(page, "commit")).toBeVisible();
});

test("the scroll hint leads past the header and then gets out of the way", async ({ page }) => {
  await page.goto("/");
  const hint = page.getByRole("link", { name: "Scroll to how Rodeo works" });

  await hint.click();
  await expect(
    page.getByRole("heading", { name: "Start with code you want the agent to copy." }),
  ).toBeInViewport();
  await expect(hint).toBeHidden();
});

test("chips stay still until the system allows motion", async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.clock.fastForward(6000);
  await expect(chip(page, "edit")).toBeVisible();

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(chip(page, "commit")).toBeVisible();
});

test.describe("server-rendered introduction", () => {
  test.use({ javaScriptEnabled: false });

  test("shows the introduction without JavaScript", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "rodeo" })).toBeVisible();
    await expect(page.getByText(/^Checks every/)).toBeVisible();
    await expect(page.getByRole("code").first()).toHaveText(/\S/);
    await expect(page.getByText("Format, lint, and types pass")).toBeVisible();

    await expect(page.getByRole("term")).toHaveText([
      "Performance",
      "Accessibility",
      "Best practices",
      "SEO",
    ]);
    await expect(page.getByRole("definition")).toHaveText(["100", "100", "100", "100"]);

    const stages = checkStages(page);
    await expect(stages.getByRole("tab", { selected: true })).toHaveAccessibleName("Every edit");
  });
});

function checkStages(page: Page) {
  return page.getByRole("tablist", { name: "When Rodeo checks" });
}

async function expectCheckResult(page: Page, stage: string, message: string) {
  const selected = checkStages(page).getByRole("tab", { selected: true });
  await expect(selected).toHaveAccessibleName(stage);
  const panel = page.getByRole("tabpanel", { name: stage, exact: true });
  await expect(panel.getByText(message)).toBeVisible();
}

test("the checks demo shows what Rodeo catches at each stage", async ({ page }) => {
  await page.goto("/");
  const stages = checkStages(page);
  await expectCheckResult(page, "Every edit", "process.env in browser code");

  await stages.evaluate((list) => list.scrollIntoView({ block: "center", behavior: "instant" }));
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await stages.getByRole("tab", { name: "Every push" }).click();
  await expectCheckResult(page, "Every push", "Unused export: formatPrice");
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  await expect(page.getByRole("tabpanel", { name: "Every edit" })).toBeHidden();

  await stages.getByRole("tab", { name: "Every pull request" }).press("Enter");
  await expectCheckResult(page, "Every pull request", "CI: Cannot find module './prices.server'");
});

test("a browser agent presses a hero chip by its name through WebMCP", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openWithWebMcp(page, "/");
  await expect
    .poll(() => callTool(page, "snapshot", {}))
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({ component: "button", label: "edit", actions: ["press"] }),
      ]),
    );

  expect(await callTool(page, "act", { steps: [{ ref: "edit", action: "press" }] })).toMatchObject({
    ok: true,
  });
  await expect(chip(page, "commit")).toBeVisible();
});

test("a browser agent can use each control the homepage says it sees, by the name shown", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      value: (text: string) => {
        document.documentElement.dataset.copied = text;
        return Promise.resolve();
      },
    });
  });
  await openWithWebMcp(page, "/");
  const shown = page.getByRole("table").locator("tbody tr");
  const rows = () =>
    shown.evaluateAll((all) =>
      all.map((row) => Array.from(row.children, (cell) => cell.textContent)),
    );

  expect(await rows()).toEqual([
    ["button", "Switch to dark theme", "press"],
    ["tabs", "When Rodeo checks", "setValue"],
    ["button", "Copy the install command", "press"],
  ]);
  await expect
    .poll(() => callTool(page, "snapshot", {}))
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({ component: "button", label: "Switch to dark theme" }),
        expect.objectContaining({
          component: "tabs",
          label: "When Rodeo checks",
          value: "edit",
          actions: ["setValue"],
          items: [
            { value: "edit", label: "Every edit" },
            { value: "push", label: "Every push" },
            { value: "pull-request", label: "Every pull request" },
          ],
        }),
        expect.objectContaining({ component: "button", label: "Copy the install command" }),
      ]),
    );

  expect(
    await callTool(page, "act", {
      steps: [
        { ref: "Copy the install command", action: "press" },
        { ref: "When Rodeo checks", action: "setValue", args: ["Every push"] },
        { ref: "Switch to dark theme", action: "press" },
      ],
    }),
  ).toMatchObject({ ok: true });
  await expectCheckResult(page, "Every push", "Unused export: formatPrice");
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
  expect((await rows())[0]).toEqual(["button", "Switch to light theme", "press"]);
  const shownCommand = await page.getByRole("code").first().innerText();
  await expect(page.locator("html")).toHaveAttribute("data-copied", shownCommand);
});

test("the home page names its repository and keeps its links in the Markdown", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const repository = await page.getByRole("link", { name: "GitHub" }).first().getAttribute("href");
  expect(await structuredData(page)).toMatchObject([
    {
      "@graph": expect.arrayContaining([
        expect.objectContaining({ "@type": "SoftwareSourceCode", codeRepository: repository }),
      ]),
    },
  ]);

  const markdownUrl = await page
    .locator('link[rel="alternate"][type="text/markdown"]')
    .getAttribute("href");
  const markdown = await (await request.get(new URL(String(markdownUrl)).pathname)).text();
  const philosophy = page.getByRole("main").getByRole("link", { name: "Read the philosophy" });
  const philosophyUrl = new URL(String(await philosophy.getAttribute("href")), origin).href;
  expect(markdown).toContain(`[Read the philosophy](${philosophyUrl})`);
  await expect(page.locator('meta[name="twitter:creator"]')).toHaveAttribute(
    "content",
    /^@\w{1,15}$/,
  );
});

test("llms.txt links the rules agents follow in the repository", async ({ request }) => {
  const index = await (await request.get("/llms.txt")).text();

  expect(index).toMatch(/\]\(\S+\/AGENTS\.md\)/);
});
