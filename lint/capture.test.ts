import { describe, expect, it, vi } from "vite-plus/test";

import { parseCapture, shotName } from "#tooling/capture-cli";
import { PageStalled } from "#tooling/capture-clock";
import { compare, evidence } from "#tooling/capture-diff";
import { report, succeeded } from "#tooling/capture-report";
import { simulatedPace } from "#tooling/capture-settle";
import { interact } from "#tooling/capture-steps";

const desktop = { name: "desktop", width: 1280, height: 800 };
const mobile = { name: "mobile", width: 390, height: 844 };

describe("scripts/capture arguments", () => {
  it("captures a route on a desktop viewport in the light scheme by default", () => {
    expect(parseCapture(["/pricing"])).toEqual({
      request: {
        route: "/pricing",
        viewports: [desktop],
        schemes: ["light"],
        motion: false,
        fullPage: false,
        video: false,
        snapshot: false,
        dpr: 1,
        steps: [],
      },
    });
  });

  it("keeps the steps in the order given", () => {
    const parsed = parseCapture([
      "/",
      "--shot",
      "before",
      "--click",
      "text=Menu",
      "--wait",
      "200",
      "--hover",
      "text=Docs",
      "--press",
      "Enter",
      "--scroll-to",
      "#pricing",
    ]);
    expect(parsed.request?.steps).toEqual([
      { action: "shot", target: "before" },
      { action: "click", target: "text=Menu" },
      { action: "wait", target: "200" },
      { action: "hover", target: "text=Docs" },
      { action: "press", target: "Enter" },
      { action: "scroll-to", target: "#pricing" },
    ]);
  });

  it("captures every viewport in every scheme it is given", () => {
    const parsed = parseCapture(["/", "--viewport", "mobile,tablet,1024x768", "--scheme", "both"]);
    expect(parsed.request?.viewports).toEqual([
      mobile,
      { name: "tablet", width: 768, height: 1024 },
      { name: "1024x768", width: 1024, height: 768 },
    ]);
    expect(parsed.request?.schemes).toEqual(["light", "dark"]);
  });

  it("reads the options that shape the capture", () => {
    const parsed = parseCapture([
      "/",
      "--full",
      "--snapshot",
      "--dpr",
      "2",
      "--of",
      "main",
      "--eval",
      "document.title",
      "--name",
      "after",
      "--origin",
      "http://127.0.0.1:4000/ignored",
    ]);
    expect(parsed.request).toMatchObject({
      fullPage: true,
      snapshot: true,
      motion: false,
      dpr: 2,
      of: "main",
      evaluate: "document.title",
      name: "after",
      origin: "http://127.0.0.1:4000",
    });
  });

  it("records a video with animations running", () => {
    expect(parseCapture(["/", "--video"]).request).toMatchObject({ video: true, motion: true });
  });

  it.for([
    { args: [], reason: "Name the route" },
    { args: ["pricing"], reason: "Name the route" },
    { args: ["/", "/pricing"], reason: "one route at a time" },
    { args: ["/", "--shiny"], reason: "Unknown option --shiny" },
    { args: ["/", "--click"], reason: "--click needs a value" },
    { args: ["/", "--viewport", "huge"], reason: "--viewport takes desktop, tablet, mobile" },
    { args: ["/", "--scheme", "sepia"], reason: "--scheme takes light, dark, or both" },
    { args: ["/", "--dpr", "9"], reason: "--dpr takes a number from 1 to 3" },
    { args: ["/", "--origin", "not a url"], reason: "--origin takes a URL" },
    { args: ["/", "--save", "../escape"], reason: "--save needs a name" },
    { args: ["/", "--save", "trip", "--eval", "window.name"], reason: "Cannot save" },
    { args: ["/?user=private", "--save", "trip"], reason: "without queries" },
    { args: ["/", "--save", "trip", "--video"], reason: "still captures" },
    { args: ["/", "--save", "trip", "--shot", "x", "--shot", "x"], reason: "unique --shot" },
    { args: ["/", "--again", "trip"], reason: "--again reuses" },
    { args: ["--again", "trip", "--click", "#extra"], reason: "--again reuses" },
    { args: ["/", "--test", "../trip"], reason: "--test needs a name" },
    { args: ["/", "--test", "trip"], reason: "--test needs an explicit --expect" },
    ...["click", "hover", "press", "scroll-to"].map((action) => ({
      args: ["/", "--expect", "main", "--" + action, "Tab", "--shot", "after", "--test", "trip"],
      reason: "after the last action",
    })),
    { args: ["/", "--responsive", "420:320"], reason: "--responsive takes" },
    { args: ["/", "--responsive", "300:4000"], reason: "--responsive takes" },
    { args: ["/", "--keyboard", "0"], reason: "--keyboard takes" },
    { args: ["/", "--frames", "300,40"], reason: "--frames takes" },
    { args: ["/", "--frames", "0,5001"], reason: "--frames takes" },
    { args: ["/", "--frames", "--video"], reason: "Use --frames" },
    { args: ["/", "--view", "nothing"], reason: "--view takes" },
    { args: ["/", "--grid", "0"], reason: "--grid takes" },
    { args: ["/", "--viewport", "constructor"], reason: "--viewport takes" },
    { args: ["/", "--origin", "file:///tmp"], reason: "--origin takes" },
    { args: ["/", "--expect", "--json"], reason: "--expect needs a value" },
    { args: ["/", "--name", "../escape"], reason: "--name takes letters" },
    { args: ["/", "--shot", "../escape"], reason: "--shot takes letters" },
  ])("rejects $args and says why", ({ args, reason }) => {
    expect(parseCapture(args).error).toContain(reason);
  });

  it.for([
    { args: ["--help"], command: "help" },
    { args: ["/", "--stop"], command: "stop" },
    { args: ["--ping"], command: "ping" },
    { args: ["--warm"], command: "warm" },
  ])("reads $args as the $command command", ({ args, command }) => {
    expect(parseCapture(args)).toEqual({ command });
  });
});

describe("scripts/capture file names", () => {
  it("names the home page, the viewport, and the scheme", () => {
    expect(shotName({ route: "/", name: undefined }, desktop, "light")).toBe("home-desktop-light");
  });

  it("flattens a nested route, drops its query, and ends with the label", () => {
    expect(shotName({ route: "/Docs/getting-started?tab=2", name: "after" }, mobile, "dark")).toBe(
      "docs-getting-started-mobile-dark-after",
    );
  });
});

describe("capture timing", () => {
  it("catches up on load and keeps steps on simulated time", async ({ onTestFinished }) => {
    vi.useFakeTimers({ now: 5000, toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    let time = 2000;
    const page = {
      goto: () => Promise.resolve(),
      evaluate: () => Promise.resolve({ started: true, time }),
    };
    const clock = {
      startOver: () => undefined,
      nextNavigation: () => Promise.resolve(),
      advance(ms: number) {
        time += ms;
      },
    };

    const pace = simulatedPace({ page, clock });
    await pace.load("/");
    expect(time).toBe(6000);
    vi.setSystemTime(20_000);
    await pace.settle();
    expect(time).toBe(7000);
  });

  it("stops at a stalled checkpoint so the page cannot be photographed again", async () => {
    const run = {
      request: { steps: [{ action: "shot", target: "before" }] },
      progress: {},
      pace: { shot: () => Promise.reject(new PageStalled("No frame.")) },
    };
    await expect(interact(run)).rejects.toThrow("step 1/1 --shot before: No frame.");
  });
});

describe("scripts/capture report", () => {
  const clean = { label: "desktop light", files: ["/shots/home-desktop-light.png"], errors: [] };

  it("prints the file and the time when the page is clean", () => {
    expect(report([clean], 95.6)).toBe("/shots/home-desktop-light.png\nno browser errors, 96 ms");
    expect(succeeded([clean])).toBe(true);
  });

  it("prints a note without failing the capture", () => {
    const slow = { ...clean, notes: ["GET /events stayed open for 3 s."] };
    expect(report([slow], 3100)).toBe(
      "/shots/home-desktop-light.png\nnote: GET /events stayed open for 3 s.\nno browser errors, 3100 ms",
    );
    expect(succeeded([slow])).toBe(true);
  });

  it("lists every file of a capture in the order it was made", () => {
    const recorded = {
      ...clean,
      files: ["/shots/home-before.png", "/shots/home.webm", "/shots/home.png"],
    };
    expect(report([recorded], 2000)).toBe(
      "/shots/home-before.png\n/shots/home.webm\n/shots/home.png\nno browser errors, 2000 ms",
    );
  });

  it("labels each variant's errors, failure, value, and snapshot when there are several", () => {
    const broken = {
      label: "mobile dark",
      files: ["/shots/home-mobile-dark.png"],
      failure: "--click text=Menu: no element matches this selector",
      evaluated: '"Home"',
      snapshot: '- main:\n  - heading "Home"',
      errors: ["404 GET /missing.css"],
    };
    expect(report([clean, broken], 120)).toBe(
      [
        "/shots/home-desktop-light.png",
        "/shots/home-mobile-dark.png",
        "mobile dark: failed. --click text=Menu: no element matches this selector",
        "mobile dark: browser errors",
        "  404 GET /missing.css",
        'mobile dark: eval "Home"',
        "mobile dark: snapshot",
        "  - main:",
        '    - heading "Home"',
        "see the errors above, 120 ms",
      ].join("\n"),
    );
    expect(succeeded([clean, broken])).toBe(false);
  });
});

describe("capture evidence", () => {
  const white = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4AWP8DwQMQMDEAAUAPfgEADYYS7QAAAAASUVORK5CYII=",
    "base64",
  );
  const cyanCorner = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4AWP8DwQMQMDEAASMDAwMAD38BAF1aGFLAAAAAElFTkSuQmCC",
    "base64",
  );
  const wider = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAEUlEQVR4AWP8DwQMUMDEgAQAXfAEAGfJVbAAAAAASUVORK5CYII=",
    "base64",
  );
  const button = { role: "button", name: "Save", box: { x: 0, y: 0, width: 2, height: 2 } };
  const before = evidence([button], null);

  it("localizes a one-pixel paint change and distinguishes it from a resize", () => {
    expect(compare(before, before, white, cyanCorner)).toMatchObject({
      changed: true,
      pixels: { count: 1, maxChannelDelta: 255, x: 1, y: 1, width: 1, height: 1 },
      geometry: [],
      accessible: [],
      focus: null,
    });
    expect(compare(before, before, white, wider).pixels).toEqual({ from: [2, 2], to: [3, 2] });
  });

  it("reports layout, focus and accessible changes even when the cropped pixels match", () => {
    const shifted = evidence([{ ...button, box: { ...button.box, x: 3 } }], "button Save");
    expect(compare(before, shifted, white, white)).toMatchObject({
      changed: true,
      pixels: null,
      geometry: [expect.stringContaining("x +3px")],
      accessible: [],
      focus: { from: null, to: "button Save" },
    });
    const renamed = evidence([{ ...button, name: "Send" }], null);
    expect(compare(before, renamed, white, white)).toMatchObject({
      changed: true,
      pixels: null,
      geometry: [],
      accessible: ['+ button "Send"', '- button "Save"'],
    });
  });
});
