import { join } from "node:path";

import { shotName } from "#tooling/capture-cli";
import { createClock, firstLine, loggedAs, PageStalled, within } from "#tooling/capture-clock";
import { diagnose } from "#tooling/capture-diagnostics";
import { motion } from "#tooling/capture-frames";
import { keyboard } from "#tooling/capture-keyboard";
import { layout } from "#tooling/capture-layout";
import { responsive } from "#tooling/capture-responsive";
import { realPace, simulatedPace, watchPage } from "#tooling/capture-settle";
import { interact, finish } from "#tooling/capture-steps";
import { watchErrors, watchNetwork } from "#tooling/capture-watch";

const lastFrameHold = 600;
const captureDeadline = 20_000;
const clockLeadLimit = 60_000;
const returnWait = 400;
const wakeLimit = 1500;
const checkInLimit = 5000;
const parallelCaptures = 4;

function deadlineFor({ steps, responsive: range, keyboard: limit = 0 }) {
  const waits = steps
    .filter(({ action, target }) => action === "wait" && /^\d+$/.test(target))
    .map(({ target }) => Number(target));
  const sampling = range ? (range.to - range.from + 1) * 70 : 0;
  return captureDeadline + sampling + limit * 100 + waits.reduce((total, wait) => total + wait, 0);
}

// why: A parked page keeps Chrome's cache of the app's modules warm for the next capture. Its
// timers and animation loops are stopped so it costs nothing while it waits.
function quiet(forgetsStorage) {
  if (forgetsStorage) {
    localStorage.clear();
    sessionStorage.clear();
  }
  const lastTimer = setTimeout(() => undefined, 0);
  for (let timer = lastTimer; timer > 0; timer -= 1) clearTimeout(timer);
  const lastFrame = requestAnimationFrame(() => undefined);
  for (let frame = lastFrame; frame > 0; frame -= 1) cancelAnimationFrame(frame);
  return Date.now();
}

async function recorded(run, video) {
  const { page } = run;
  const pointer = await page.screencast.showActions();
  try {
    const result = await interact(run);
    await page.waitForTimeout(lastFrameHold);
    return result;
  } finally {
    await pointer.dispose();
    await page.screencast.stop();
    run.files.push(video);
  }
}

const forgetStorage = "try { localStorage.clear(); sessionStorage.clear(); } catch {}";

// why: A router saves the scroll position while its page is being left, which is after the
// parked page's storage was cleared, and the next page restores it. The first document of a
// capture clears storage again before the app reads it. A document the page moves on to keeps
// what the first one stored.
async function loadedAfresh({ cdp }, pace, url) {
  const { identifier } = await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: forgetStorage,
  });
  const remembersAgain = () =>
    cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier }).catch(() => undefined);
  try {
    return await pace.load(url, remembersAgain);
  } finally {
    await remembersAgain();
  }
}

function sizeOf({ width, height }) {
  return { width, height };
}

function shapeOf({ viewport, scheme, request }) {
  return `${viewport.width}x${viewport.height} ${scheme} ${request.motion}`;
}

// why: A tab that last showed the same viewport and scheme needs no resize, and Chrome still
// holds that page's modules in memory.
function takeParked(idle, shape) {
  const fitting = idle.findLastIndex((tab) => tab.shape === shape);
  return idle.splice(fitting === -1 ? idle.length - 1 : fitting, 1)[0];
}

async function fit(tab, variant) {
  const { viewport, scheme, request } = variant;
  const shape = shapeOf(variant);
  if (tab.shape === shape) return;
  await Promise.all([
    tab.page.setViewportSize(sizeOf(viewport)),
    tab.page.emulateMedia({
      colorScheme: scheme,
      reducedMotion: request.motion ? "no-preference" : "reduce",
    }),
  ]);
  if (request.dpr !== 1)
    await tab.cdp.send("Emulation.setDeviceMetricsOverride", {
      ...sizeOf(viewport),
      deviceScaleFactor: request.dpr,
      mobile: false,
    });
  tab.shape = shape;
}

// why: A parked tab's simulated clock stands still, so it falls behind the real one. The page
// would then read a time in the past and render dates that the server did not.
async function wake(tab) {
  await Promise.all([
    tab.cdp.send("Page.setWebLifecycleState", { state: "active" }),
    tab.context.clearCookies(),
  ]);
  const behind = Date.now() - (await tab.page.evaluate(quiet, false));
  if (behind > 0) await tab.clock.skip(behind);
  return tab;
}

// why: A capture that arrives while every tab is still being put back waits for one, because a
// new tab has none of the app's modules cached.
async function parkedFor(pool, shape, waits = true) {
  if (waits && pool.idle.length === 0 && pool.returning.size > 0) {
    const returned = await within(returnWait, Promise.race(pool.returning));
    return parkedFor(pool, shape, returned);
  }
  return takeParked(pool.idle, shape);
}

function disposable(request) {
  return ["video", "frames", "diagnose", "save", "test", "keyboard", "responsive"].some(
    (key) => request[key],
  );
}

async function open(browser, dpr) {
  const context = await browser.newContext({ deviceScaleFactor: dpr });
  await context.addInitScript(watchPage);
  return context;
}

export function createCapturer({ browser, outputDirectory }) {
  const pools = new Map();

  function poolFor(dpr) {
    const existing = pools.get(dpr);
    if (existing !== undefined) return existing;
    const pool = { idle: [], returning: new Set() };
    pools.set(dpr, pool);
    return pool;
  }

  async function newTab(dpr) {
    const context = await open(browser, dpr);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const tab = { context, page, cdp, errors: [], notes: [], network: watchNetwork(page) };
    tab.clock = createClock(cdp, tab.network, (note) => tab.notes.push(note));
    await cdp.send("Page.enable");
    cdp.on("Page.frameNavigated", ({ frame }) => {
      if (frame.parentId === undefined) tab.clock.navigated();
    });
    watchErrors(tab);
    return tab;
  }

  async function checkOut(dpr, variant) {
    const parked = disposable(variant.request)
      ? undefined
      : await parkedFor(poolFor(dpr), shapeOf(variant));
    return parked === undefined ? newTab(dpr) : awake(dpr, parked);
  }

  // why: A parked page can be in the middle of a reload that the dev server asked for, and it
  // may not answer. A tab that does not wake in time is replaced.
  async function awake(dpr, parked) {
    if (await within(wakeLimit, wake(parked)).catch(() => false)) return parked;
    void parked.context.close().catch(loggedAs("Closing a tab that did not wake"));
    return newTab(dpr);
  }

  // why: A clipped screenshot makes Chrome drop its largest cached script, and the next page
  // load would fetch and compile it again. Loading the page once more, after the capture has
  // answered, puts it back.
  async function checkIn(dpr, tab, reloads) {
    try {
      if (reloads !== undefined) await simulatedPace(tab).load(reloads);
      const pageTime = await tab.page.evaluate(quiet, true);
      if (pageTime - Date.now() > clockLeadLimit) {
        await tab.context.close();
        return;
      }
      await tab.cdp.send("Page.setWebLifecycleState", { state: "frozen" });
      poolFor(dpr).idle.push(tab);
    } catch {
      await tab.context.close().catch(() => undefined);
    }
  }

  async function checkedIn(dpr, tab, reloads) {
    if (await within(checkInLimit, checkIn(dpr, tab, reloads))) return;
    await tab.context.close().catch(() => undefined);
  }

  function giveBack(dpr, tab, reloads) {
    const { returning } = poolFor(dpr);
    const returned = checkedIn(dpr, tab, reloads).finally(() => returning.delete(returned));
    returning.add(returned);
  }

  async function captureOn(tab, variant, files, progress) {
    const { origin, request, viewport, scheme } = variant;
    const { page, cdp } = tab;
    const base = join(outputDirectory, shotName(request, viewport, scheme));
    const video = `${base}.webm`;
    const pace =
      request.video || request.frames
        ? realPace(page)
        : simulatedPace(tab, { animates: request.motion });
    const run = {
      page,
      cdp,
      pace,
      request,
      base,
      files,
      progress,
      origin,
      checkpoints: [],
      add: progress.add,
    };
    const reportDiagnostics = request.diagnose ? await diagnose(run) : undefined;

    progress.doing = "setting the viewport and color scheme";
    await fit(tab, variant);
    progress.doing = "starting the video";
    if (request.video) await page.screencast.start({ path: video, size: sizeOf(viewport) });
    progress.doing = "loading the page";
    if (request.frames) run.motion = motion(run);
    const load = () => loadedAfresh(tab, pace, origin + request.route);
    const unsettled = await (run.motion ? run.motion.during(-1, load) : load());
    if (unsettled !== undefined) tab.errors.push(unsettled);
    const result = request.video ? await recorded(run, video) : await interact(run);
    await run.motion?.stop(result.failure);
    progress.doing = "taking the screenshot";
    await finish(run, result);
    if (request.save) result.checkpoints = run.checkpoints;
    await reportDiagnostics?.(unsettled);
    if (!result.failure) await run.motion?.show();
    if (!result.failure && request.layout) {
      progress.doing = "measuring layout";
      await layout(run);
    }
    if (!result.failure && request.responsive) await responsive(run);
    if (!result.failure && request.keyboard) await keyboard(run);
    return result;
  }

  async function outcome(tab, variant, files, add) {
    const progress = { doing: "starting", add };
    const deadline = deadlineFor(variant.request);
    const work = captureOn(tab, variant, files, progress);
    work.catch(loggedAs("A capture"));
    if (await within(deadline, work)) return { result: await work, reusable: true };
    const failure = `Timed out after ${deadline / 1000} s while ${progress.doing}.`;
    return { result: { failure }, reusable: false };
  }

  async function captureVariant(variant, retries = 1) {
    const { origin, request, viewport, scheme } = variant;
    const tab = await checkOut(request.dpr, variant);
    const withoutOrigin = (lines) => lines.map((line) => line.replaceAll(origin, ""));
    const reported = () => ({ errors: withoutOrigin(tab.errors), notes: withoutOrigin(tab.notes) });
    const label = `${viewport.name} ${scheme}`;
    const files = [];
    const sections = [];
    const data = {};
    function add(title, value, lines) {
      data[title] = value;
      sections.push({ title, lines });
    }
    const clipped = request.fullPage || request.of !== undefined;
    let reusable = true;
    tab.errors.length = 0;
    tab.notes.length = 0;
    tab.network.forget();
    try {
      const finished = await outcome(tab, variant, files, add);
      reusable = finished.reusable;
      return { label, files, ...finished.result, sections, ...data, ...reported() };
    } catch (error) {
      reusable = !(error instanceof PageStalled);
      if (!reusable && retries > 0 && !request.steps.length && request.evaluate === undefined)
        return await captureVariant(variant, retries - 1);
      return { label, files, failure: firstLine(error), sections, ...data, ...reported() };
    } finally {
      if (reusable && !disposable(request))
        giveBack(request.dpr, tab, clipped ? origin + request.route : undefined);
      else void tab.context.close().catch(loggedAs("Closing a capture context"));
    }
  }

  const waiting = [];
  let active = 0;

  async function schedule(variant) {
    if (active < parallelCaptures) active += 1;
    else await new Promise((resume) => waiting.push(resume));
    try {
      return await captureVariant(variant);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active -= 1;
    }
  }

  return {
    async openTab() {
      poolFor(1).idle.push(await newTab(1));
    },

    async preload(url) {
      const parked = poolFor(1).idle.pop();
      const tab = await (parked === undefined ? newTab(1) : awake(1, parked));
      try {
        await simulatedPace(tab).load(url);
      } finally {
        await checkIn(1, tab);
      }
    },

    async capture(request, origin) {
      return Promise.all(
        request.viewports.flatMap((viewport) =>
          request.schemes.map((scheme) => schedule({ origin, request, viewport, scheme })),
        ),
      );
    },
  };
}
