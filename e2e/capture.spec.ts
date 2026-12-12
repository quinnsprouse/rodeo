import { readFileSync } from "node:fs";

import { useCapture } from "./capture";
import { expect, test } from "./fixtures";

function showMarker() {
  const marker = document.createElement("div");
  marker.id = "marker";
  marker.style.cssText =
    "position:absolute;left:1500px;top:1200px;width:40px;height:40px;background:#0080ff";
  document.body.replaceChildren(marker);
  marker.scrollIntoView({ behavior: "instant" });
  return [scrollX, scrollY];
}

test.describe("scripts/capture", () => {
  test.describe.configure({ mode: "default" });

  const { captureWith, artifact } = useCapture();

  test("crops the requested element after scrolling in both directions", async ({ page }) => {
    const { stdout } = await captureWith(
      "/",
      "--name",
      "scrolled",
      "--eval",
      `(${showMarker.toString()})()`,
      "--of",
      "#marker",
    );
    expect(stdout).toMatch(/^eval \[[1-9]\d*,[1-9]\d*\]$/m);

    const png = readFileSync(artifact("home-desktop-light-scrolled.png"));
    const pixel = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const context = document.createElement("canvas").getContext("2d");
      if (!context) throw new Error("Canvas is unavailable");
      context.drawImage(image, 0, 0);
      return [...context.getImageData(20, 20, 1, 1).data];
    }, png.toString("base64"));
    expect(pixel).toEqual([0, 128, 255, 255]);
  });

  test("screenshots a page at the viewport asked for, then reports a missing page", async () => {
    const { stdout } = await captureWith("/", "--viewport", "mobile", "--eval", "document.title");
    const file = artifact("home-mobile-light.png");
    expect(stdout).toContain(file);
    expect(stdout).toContain("no browser errors");
    expect(stdout).toMatch(/^eval ".+"$/m);

    const png = readFileSync(file);
    expect(png.toString("latin1", 12, 16), "The file is a PNG").toBe("IHDR");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([390, 844]);

    const missing = await captureWith("/no-such-page").catch((error: unknown) => error);
    expect(missing).toMatchObject({
      code: 1,
      stdout: expect.stringContaining("404 GET /no-such-page"),
    });
  });

  test("reports a missing click target", async () => {
    const missing = await captureWith("/", "--click", "text=No such thing").catch(
      (error: unknown) => error,
    );
    expect(missing).toMatchObject({
      code: 1,
      stdout: expect.stringContaining("--click text=No such thing: no element matches"),
    });
  });

  test("returns selectors and structured layout data without leaking the previous page", async () => {
    const toggle = 'role=button[name="Switch to dark theme"s]';
    const { stdout } = await captureWith(
      "/",
      "--targets",
      "--inspect",
      toggle,
      "--diagnose",
      "--json",
    );
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      ok: true,
      variants: [
        {
          targets: expect.arrayContaining([expect.objectContaining({ selector: toggle })]),
          inspect: {
            width: expect.any(Number),
            font: expect.stringMatching(/\d+px/),
            typography: { fontSize: expect.stringMatching(/px$/), fontFamily: expect.any(String) },
            ancestors: expect.arrayContaining([expect.objectContaining({ tag: "button" })]),
            sources: [],
          },
          diagnose: { started: true, shifts: expect.any(Array), problems: [] },
        },
      ],
    });
    const toggled = await captureWith("/", "--click", toggle, "--targets");
    expect(toggled.stdout).toContain('role=button[name="Switch to light theme"s]');
  });

  test("explains a hidden target instead of suggesting a different action", async () => {
    const failure = await captureWith("/", "--click", "head", "--json").catch(
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({
      code: 1,
      message: expect.stringContaining('"center":"hidden"'),
      stdout: expect.stringContaining('"center":"hidden"'),
    });
    expect(failure).not.toMatchObject({ stdout: expect.stringContaining('"suggestions"') });
  });

  test("suggests only live targets after a failed step and still prints the requested snapshot", async () => {
    const failure = await captureWith(
      "/",
      "--click",
      'role=button[name="Switch to dark theme"]',
      "--click",
      'role=button[name="Switch to ligt theme"]',
      "--snapshot",
    ).catch((error: unknown) => error);
    expect(failure).toMatchObject({
      code: 1,
      stdout: expect.stringMatching(
        /step 2\/2[\s\S]*suggestions\n +role=button\[name="Switch to light theme"s\][\s\S]*snapshot\n/,
      ),
    });
  });

  test("rejects ambiguous actions in strict mode and keeps a viewport when a crop is missing", async () => {
    const ambiguous = await captureWith("/", "--strict", "--click", "button").catch(
      (error: unknown) => error,
    );
    expect(ambiguous).toMatchObject({
      code: 1,
      stdout: expect.stringMatching(
        /matches\. Choose one element\.[\s\S]*suggestions\n +role=button/,
      ),
    });
    const missing = await captureWith("/", "--of", "#missing-crop").catch(
      (error: unknown) => error,
    );
    expect(missing).toMatchObject({ code: 1, stdout: expect.stringContaining("-viewport.png") });
  });

  test("collects page errors even when the diagnostic capture fails", async () => {
    const broken = await captureWith(
      "/",
      "--diagnose",
      "--eval",
      'console.error("hydration probe")',
    ).catch((error: unknown) => error);
    expect(broken).toMatchObject({
      code: 1,
      stdout: expect.stringMatching(/browser errors[\s\S]*diagnose[\s\S]*hydration probe/),
    });
  });

  test("hydrates in the system theme and advances page time through the full wait", async () => {
    const waited = await captureWith(
      "/",
      "--scheme",
      "dark",
      "--wait",
      "5000",
      "--eval",
      "performance.now()",
      "--snapshot",
    );
    expect(waited.stdout, "Only a hydrated browser can know the system theme").toContain(
      'button "Switch to light theme"',
    );
    expect(
      Number(/^eval ([\d.]+)$/m.exec(waited.stdout)?.[1]),
      "Page time advances through the entire simulated wait",
    ).toBeGreaterThanOrEqual(6000);
  });

  test("settles pending transitions and resets scroll between captures", async () => {
    const copied = await captureWith(
      "/",
      "--click",
      "role=button[name=/^Copy /]",
      "--wait",
      "1500",
      "--snapshot",
    );
    expect(copied.stdout, "The timeout due at the end of the wait has run").not.toContain(
      "Copied to clipboard",
    );

    const hovered = await captureWith(
      "/",
      "--hover",
      "role=button[name=/^Switch to (dark|light) theme$/]",
      "--eval",
      'document.querySelector("button:hover").getAnimations().length',
    );
    expect(hovered.stdout, "The transition the hover started has ended").toMatch(/^eval 0$/m);

    await captureWith("/", "--scroll-to", "600");
    const next = await captureWith("/", "--eval", "scrollY");
    expect(next.stdout, "A capture does not start where the last one scrolled to").toMatch(
      /^eval 0$/m,
    );
  });

  test("samples the last action once and labels the painted frames", async ({ page }) => {
    const { stdout } = await captureWith(
      "/",
      "--of",
      'button[aria-label^="Switch to"]',
      "--click",
      'role=button[name="Switch to dark theme"]',
      "--expect",
      'role=button[name="Switch to light theme"]',
      "--frames",
      "0,200,650",
      "--json",
    );
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      ok: true,
      variants: [
        {
          frames: {
            action: "click",
            cropped: true,
            timings: [
              { requestedMs: 0, frameMs: expect.any(Number) },
              { requestedMs: 200, frameMs: expect.any(Number) },
              { requestedMs: 650, frameMs: expect.any(Number) },
            ],
          },
        },
      ],
    });
    const sheet = readFileSync(artifact("home-desktop-light.frames.png"));
    const changed = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = "data:image/png;base64," + base64;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable.");
      ctx.drawImage(image, 0, 0);
      const sample = (column: number) =>
        ctx.getImageData(Math.round(((column + 0.5) * image.width) / 3) - 10, 20, 20, 20).data;
      const before = sample(0);
      const after = sample(2);
      return before.some((value, index) => value !== after[index]);
    }, sheet.toString("base64"));
    expect(changed).toBe(true);
  });

  test("records a video with a shot before the step, and lists the page's elements", async ({
    page,
  }) => {
    const { stdout } = await captureWith(
      "/",
      "--video",
      "--shot",
      "before",
      "--press",
      "Tab",
      "--snapshot",
      "--name",
      "proof",
    );
    const files = ["home-desktop-light-proof-before.png", "home-desktop-light-proof.webm"];
    expect(stdout.split("\n").slice(0, 3)).toEqual(
      [...files, "home-desktop-light-proof.png"].map((file) => artifact(file)),
    );
    expect(stdout).toMatch(/^snapshot\n {2}- /m);

    const video = artifact("home-desktop-light-proof.webm");
    const source = readFileSync(video).toString("base64");
    await page.setContent(`<video src="data:video/webm;base64,${source}"></video>`);
    await expect
      .poll(
        () =>
          page
            .locator("video")
            .evaluate(
              (clip: HTMLVideoElement) => clip.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA,
            ),
        {
          message: "The browser can decode the first video frame",
        },
      )
      .toBe(true);
  });
});
