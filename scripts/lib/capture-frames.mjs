import { setTimeout as delay } from "node:timers/promises";

import { loggedAs, within } from "#tooling/capture-clock";
import { render } from "#tooling/capture-paint";

const events = { click: "click", hover: "mouseover", press: "keydown", "scroll-to": "scroll" };

function mark(event) {
  const marker = {};
  document.addEventListener(
    event,
    () => {
      marker.at = performance.timeOrigin + performance.now();
    },
    { capture: true, once: true },
  );
  return marker;
}

function paintTime() {
  const paint = performance.getEntriesByName("first-contentful-paint")[0];
  const navigation = performance.getEntriesByType("navigation")[0];
  return performance.timeOrigin + (paint?.startTime ?? navigation?.domContentLoadedEventStart ?? 0);
}

function sampler(run, load) {
  const { cdp, request } = run;
  const wanted = request.frames;
  const first = Promise.withResolvers();
  const queued = [];
  const selected = [];
  let start;
  let last;

  function consider(frame) {
    const ms = Math.round(frame.time - start);
    if (load && ms < -20) return;
    for (const [index, at] of wanted.entries()) {
      const previous = selected[index];
      if (!previous || (ms <= at && (ms > previous.ms || previous.ms > at)))
        selected[index] = { frame, ms };
    }
  }

  function collect({ data, metadata, sessionId }) {
    void cdp
      .send("Page.screencastFrameAck", { sessionId })
      .catch(loggedAs("Acknowledging a frame"));
    const frame = {
      data,
      time: metadata.timestamp ? metadata.timestamp * 1000 : Date.now(),
      x: metadata.scrollOffsetX,
      y: metadata.scrollOffsetY,
    };
    last = frame;
    if (start === undefined) {
      queued.push(frame);
      if (queued.length > 32) queued.shift();
    } else consider(frame);
    first.resolve();
  }

  async function begin() {
    cdp.on("Page.screencastFrame", collect);
    await cdp.send("Page.startScreencast", {
      format: "png",
      maxWidth: 1600,
      maxHeight: 1600,
      everyNthFrame: 1,
    });
    if (!load) await within(350, first.promise);
  }

  function anchor(time) {
    start = time;
    for (const frame of queued) consider(frame);
    queued.length = 0;
  }

  async function finish(failed) {
    if (start !== undefined && !failed)
      await delay(Math.max(0, start + wanted.at(-1) + 80 - Date.now()));
    cdp.off("Page.screencastFrame", collect);
    await cdp.send("Page.stopScreencast");
    if (failed) return [];
    if (!last) throw new Error("Chromium sent no frames. Try --video.");
    return wanted.map((at, i) => {
      const { frame, ms } = selected[i] ?? { frame: last, ms: Math.round(last.time - start) };
      return { at, ms, frame };
    });
  }
  return { begin, anchor, finish };
}

function sampledArea(samples, viewport, clip) {
  if (!clip) return null;
  const { width, height } = viewport;
  const fits = samples.every(({ frame }) => {
    const x = clip.x - frame.x;
    const y = clip.y - frame.y;
    return x >= 0 && y >= 0 && x + clip.width <= width && y + clip.height <= height;
  });
  return fits ? clip : null;
}

async function contactSheet({ samples, viewport, crop, dataLoad }) {
  const { width, height } = crop ?? viewport;
  const scale = Math.min(1, 380 / width, 360 / height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const columns = Math.min(samples.length, samples.length === 4 ? 2 : 3);
  const tile = Math.max(168, w);
  const gutter = 10;
  const caption = 29;
  const canvas = document.createElement("canvas");
  canvas.width = columns * (tile + gutter) + gutter;
  canvas.height = Math.ceil(samples.length / columns) * (h + caption + gutter) + gutter;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#18191d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = "12px ui-monospace, monospace";
  ctx.textBaseline = "middle";
  await Promise.all(
    samples.map(async ({ frame, at, ms }, i) => {
      const image = new Image();
      image.src = "data:image/png;base64," + frame.data;
      await image.decode();
      const sx = crop ? crop.x - frame.x : 0;
      const sy = crop ? crop.y - frame.y : 0;
      const dx = image.width / viewport.width;
      const dy = image.height / viewport.height;
      const left = gutter + (i % columns) * (tile + gutter);
      const top = gutter + Math.floor(i / columns) * (h + caption + gutter);
      ctx.drawImage(
        image,
        sx * dx,
        sy * dy,
        width * dx,
        height * dy,
        left + (tile - w) / 2,
        top,
        w,
        h,
      );
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(at + " ms", left, top + h + caption / 2);
      ctx.fillStyle = "#b2b5c0";
      ctx.textAlign = "right";
      ctx.fillText(
        ms < 0 && !dataLoad ? "before" : "frame " + ms + " ms",
        left + tile,
        top + h + caption / 2,
      );
    }),
  );
  return { frames: canvas.toDataURL() };
}

export function motion(run) {
  const { page, request } = run;
  const index = request.steps.findLastIndex((step) => Object.hasOwn(events, step.action));
  const load = index === -1;
  const action = load ? "load" : request.steps[index].action;
  const collector = sampler(run, load);
  let started = false;
  let samples;

  async function during(at, work, element) {
    if (at !== index) return work();
    if (element && action !== "scroll-to" && request.of)
      await element.scrollIntoViewIfNeeded({ timeout: 2000 });
    await collector.begin();
    started = true;
    const marker = load ? null : await page.evaluateHandle(mark, events[action]);
    const before = Date.now();
    try {
      const result = await work();
      const time = load
        ? await page.evaluate(paintTime)
        : await marker.evaluate((state) => state.at).catch(() => undefined);
      collector.anchor(time ?? before);
      return result;
    } finally {
      await marker?.dispose();
    }
  }

  async function stop(failure) {
    if (started) samples = await collector.finish(failure);
  }

  async function show() {
    const viewport = page.viewportSize();
    const crop = sampledArea(samples, viewport, run.clip);
    const timings = samples.map(({ at, ms }) => ({ requestedMs: at, frameMs: ms }));
    const lines = [
      "After " + action + " · requested → recorded frame (ms)",
      timings
        .map((t) => t.requestedMs + " → " + (t.frameMs < 0 ? "before" : t.frameMs))
        .join(" · "),
    ];
    if (run.clip && !crop) lines.push("Used the viewport because the crop left the frame.");
    const data = { action, timings, cropped: Boolean(crop) };
    run.add("frames", data, lines);
    await render(run, contactSheet, { samples, viewport, crop, dataLoad: load });
  }
  return { during, stop, show };
}
