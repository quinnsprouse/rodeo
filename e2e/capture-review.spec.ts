import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { useCapture } from "./capture";
import { baseURL } from "./environment";
import { expect, test } from "./fixtures";

function showRows() {
  const root = document.createElement("section");
  root.id = "rows";
  root.style.cssText = "width:240px;display:grid;gap:16px;position:absolute;top:1000px;left:20px";
  for (const title of ["One", "Two", "Three"]) {
    const row = document.createElement("div");
    row.style.cssText = "height:40px;display:flex;gap:12px;align-items:center";
    const icon = document.createElement("i");
    icon.style.cssText = "width:36px;height:36px;background:tomato";
    const label = document.createElement("span");
    label.textContent = title;
    if (title === "Two") label.style.translate = "3px";
    row.append(icon, label);
    root.append(row);
  }
  document.body.replaceChildren(root);
}

function narrowWindow() {
  const label = document.createElement("div");
  label.id = "sample";
  label.textContent = "Room for this label";
  const style = document.createElement("style");
  style.textContent =
    "#sample {width: 200px;white-space:nowrap;overflow:hidden;} @media (width: 333px){#sample{width:20px}} @media (width >= 335px){#sample{white-space:normal;width:65px}}";
  document.body.replaceChildren(style, label);
}

function showKeyboard() {
  const panel = document.createElement("section");
  panel.id = "panel";
  const style = document.createElement("style");
  style.textContent =
    "#panel button {outline:none;box-shadow:none} #panel button:first-child:focus {outline:2px solid purple}";
  for (const name of ["Second", "First", "Removed", "Disabled"]) {
    const button = document.createElement("button");
    button.textContent = name;
    if (name === "First") button.tabIndex = 1;
    if (name === "Removed") button.tabIndex = -1;
    if (name === "Disabled") button.disabled = true;
    panel.append(button);
  }
  const missing = document.createElement("span");
  missing.setAttribute("role", "button");
  missing.textContent = "Unreachable";
  panel.append(missing);
  document.body.replaceChildren(style, panel);
}

test.describe("capture reviews", () => {
  test.describe.configure({ mode: "default" });
  const { captureWith, artifact } = useCapture();

  test("measures in CSS pixels and draws separate guides on true 2× captures", async () => {
    const { stdout } = await captureWith(
      "/",
      "--eval",
      "(" + showRows.toString() + ")()",
      "--of",
      "#rows",
      "--rows",
      "div",
      "--target",
      "span",
      "--dpr",
      "2",
      "--view",
      "all",
      "--json",
    );
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      ok: true,
      variants: [
        {
          layout: {
            direction: "vertical",
            viewport: { dpr: 2 },
            reference: {
              inset: { value: 48, count: 2, total: 3, token: "--space-xxl" },
              gap: { value: 12 },
              gapAfter: { value: 16 },
            },
            differences: [
              { index: 2, name: "Two", field: "inset", delta: 3 },
              { index: 2, name: "Two", field: "gap", delta: 3 },
            ],
          },
        },
      ],
    });
    const file = artifact("home-desktop-light");
    const clean = readFileSync(file + ".png");
    expect([clean.readUInt32BE(16), clean.readUInt32BE(20)]).toEqual([480, 304]);
    for (const view of ["guides", "boxes", "spacing", "grid"]) {
      const layer = readFileSync(file + "." + view + ".png");
      expect([layer.readUInt32BE(16), layer.readUInt32BE(20)]).toEqual([480, 304]);
      expect(layer.equals(clean)).toBe(false);
    }
  });

  test("finds clipping at one exact width and captures the adjacent states", async () => {
    const { stdout } = await captureWith(
      "/",
      "--of",
      "#sample",
      "--eval",
      "(" + narrowWindow.toString() + ")()",
      "--responsive",
      "330:337",
      "--json",
    );
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      ok: true,
      variants: [
        {
          responsive: {
            intervals: expect.arrayContaining([
              expect.objectContaining({ kind: "clip", from: 333, to: 333, axis: "x" }),
              expect.objectContaining({ kind: "wrap", from: 335, to: 337 }),
            ]),
            boundary: [
              { width: 332, viewport: false },
              { width: 333, viewport: false },
            ],
          },
        },
      ],
    });
    const widths = [332, 333].map((at) =>
      readFileSync(artifact("home-desktop-light.width-" + at + ".png")).readUInt32BE(16),
    );
    expect(widths).toEqual([200, 20]);
    const next = await captureWith("/", "--eval", "innerWidth");
    expect(next.stdout).toContain("eval 1280");
  });

  test("follows browser tab order and distinguishes a limit from a missed control", async () => {
    const args = [
      "/",
      "--of",
      "#panel",
      "--eval",
      "(" + showKeyboard.toString() + ")()",
      "--json",
      "--keyboard",
    ];
    const { stdout } = await captureWith(...args);
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      variants: [
        {
          keyboard: {
            stop: "repeat",
            skipped: ["Unreachable"],
            unseen: [],
            excluded: ["Removed"],
            order: [
              { step: 1, name: "First", focus: "none detected", warning: true },
              { step: 2, name: "Second", focus: "outline", warning: false },
            ],
          },
        },
      ],
    });
    expect(existsSync(artifact("home-desktop-light.keyboard.png"))).toBe(true);
    const limited = await captureWith(...args, "1");
    const short: unknown = JSON.parse(limited.stdout);
    expect(short).toMatchObject({
      variants: [{ keyboard: { stop: "limit", unseen: ["Second"] } }],
    });
  });

  test("keeps the storage of parallel viewports independent", async () => {
    const { stdout } = await captureWith(
      "/",
      "--viewport",
      "mobile,desktop",
      "--eval",
      '(async()=>{localStorage.setItem("width",String(innerWidth));await new Promise(done=>setTimeout(done,200));return localStorage.getItem("width")})()',
    );
    expect(stdout).toContain('mobile light: eval "390"');
    expect(stdout).toContain('desktop light: eval "1280"');
  });

  test("keeps scoped target selectors unique on the whole page", async () => {
    const { stdout } = await captureWith(
      "/",
      "--eval",
      `document.body.innerHTML='<div id="edit"><button>Save</button></div><button>Save</button>';document.querySelector("#edit button").focus()`,
      "--of",
      "#edit",
      "--targets",
      "--json",
    );
    const result: unknown = JSON.parse(stdout);
    expect(result).toMatchObject({
      ok: true,
      variants: [
        { targets: [{ selector: '#edit >> role=button[name="Save"s]', state: { focused: true } }] },
      ],
    });
  });

  test("replays all saved checkpoints after a restart and writes a test only once", async () => {
    const toggle = 'button[aria-label^="Switch to"]';
    const from = 'role=button[name="Switch to dark theme"s]';
    const to = 'role=button[name="Switch to light theme"s]';
    const saved = await captureWith(
      "/",
      "--of",
      toggle,
      "--shot",
      "before",
      "--click",
      from,
      "--expect",
      to,
      "--save",
      "theme",
    );
    const baseline = artifact("reviews", "theme", "baseline.json");
    const original = readFileSync(baseline, "utf8");
    expect(saved.stdout).toContain(baseline);
    expect(original).not.toContain(baseURL);
    await captureWith("--stop");
    const again = await captureWith("--again", "theme", "--test", "switch-theme", "--json");
    const testFile = artifact("tests", "switch-theme.spec.ts");
    const result: unknown = JSON.parse(again.stdout);
    expect(result).toMatchObject({
      ok: true,
      changed: 0,
      test: testFile,
      variants: [
        {
          comparison: [
            { shot: "before", changed: false },
            { shot: null, changed: false },
          ],
        },
      ],
    });
    const source = readFileSync(testFile, "utf8");
    expect(source).toContain('from "./fixtures"');
    expect(source).toContain("Switch to dark theme");
    expect(source).toContain("Switch to light theme");
    expect(source).toContain(".toBeVisible()");
    const duplicate = await captureWith("--again", "theme", "--test", "switch-theme").catch(
      (error: unknown) => error,
    );
    expect(duplicate).toMatchObject({ code: 1, stdout: expect.stringContaining("already exists") });
    const replace = await captureWith("/", "--save", "theme").catch((error: unknown) => error);
    expect(replace).toMatchObject({ code: 1, stdout: expect.stringContaining("already exists") });
    expect(readFileSync(baseline, "utf8")).toBe(original);
    const file = saved.stdout.split("\n").find((line) => line.endsWith(".png")) ?? "";
    writeFileSync(file, "corrupted");
    const broken = await captureWith("--again", "theme").catch((error: unknown) => error);
    expect(broken).toMatchObject({
      code: 1,
      stdout: expect.stringContaining("differs from the baseline"),
    });
  });

  test("only exports a replay that checks the outcome of its final action", async () => {
    const from = 'role=button[name="Switch to dark theme"s]';
    const to = 'role=banner >> role=button[name="Switch to light theme"s]';
    await captureWith("/", "--expect", from, "--click", from, "--save", "toggle");
    const args = ["--again", "toggle", "--test", "outcome"];
    const failure = await captureWith(...args).catch((error: unknown) => error);
    const file = artifact("tests", "outcome.spec.ts");
    expect(failure).toMatchObject({
      code: 1,
      stdout: expect.stringContaining("after the last action"),
    });
    expect(existsSync(file)).toBe(false);
    await captureWith(...args, "--expect", to);
    expect(readFileSync(file, "utf8")).toMatch(
      /\.click\(\);[\s\S]*role=banner >> role=button.*Switch to light theme[\s\S]*\.toBeVisible\(\)/,
    );
  });

  test("a failed expectation saves neither a baseline nor a passing test", async () => {
    const attempt = await captureWith(
      "/",
      "--save",
      "failed",
      "--test",
      "failed",
      "--expect",
      "#no-such-outcome",
      "--json",
    ).catch((error: unknown) => error);
    expect(attempt).toMatchObject({
      code: 1,
      stdout: expect.stringContaining("--expect #no-such-outcome"),
    });
    expect(existsSync(artifact("reviews", "failed", "baseline.json"))).toBe(false);
    expect(existsSync(artifact("tests", "failed.spec.ts"))).toBe(false);
  });
});
