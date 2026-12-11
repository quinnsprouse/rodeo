import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { baseURL } from "./environment";
import { expect, test } from "./fixtures";

const capture = fileURLToPath(new URL("../scripts/capture", import.meta.url));
const run = promisify(execFile);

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

  let state = "";
  const captureWith = (...args: string[]) =>
    run(capture, [...args, "--origin", baseURL], {
      env: { ...process.env, CAPTURE_STATE: state },
    });

  test.beforeAll(() => {
    state = mkdtempSync(join(tmpdir(), "rodeo-capture-"));
  });

  test.afterAll(async () => {
    await captureWith("--stop");
    rmSync(state, { recursive: true, force: true });
  });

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

    const png = readFileSync(join(state, "home-desktop-light-scrolled.png"));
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
    const file = join(state, "home-mobile-light.png");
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
      [...files, "home-desktop-light-proof.png"].map((file) => join(state, file)),
    );
    expect(stdout).toMatch(/^snapshot\n {2}- /m);

    const video = join(state, "home-desktop-light-proof.webm");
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
