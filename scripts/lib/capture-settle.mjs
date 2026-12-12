import { setTimeout as delay } from "node:timers/promises";

import { PageStalled, within } from "#tooling/capture-clock";

const slice = 250;
const sliceLimit = 20;
const settleTime = 1000;
const settleRounds = 3;
const retakes = 2;
const waitSlice = 100;
const unhurriedSlices = 8;
const breather = 5;
const patience = 2000;
const patientPoll = 20;
const stalledAfter = 250;
const realTimeLimit = 5000;
const commitHeardLimit = 100;
const frameSlice = 250;
const frameLimit = 100;
const frameBudget = 8;
const neverStarted = "The page did not hydrate. React never started.";
const neverLoaded = "The page did not finish loading. The dev server may have restarted.";
const stillRendering =
  "The page did not settle. React was still rendering after 5 simulated seconds.";

export function watchPage() {
  const pageTime = Date.now;
  const roots = new Set();
  let changes = 0;
  const reactDevtools = "__REACT_DEVTOOLS_GLOBAL_HOOK__";
  const tanStackRouter = "__TSR_ROUTER__";
  const devtools = window[reactDevtools] ?? {
    supportsFiber: true,
    renderers: new Map(),
    inject(renderer) {
      const id = this.renderers.size + 1;
      this.renderers.set(id, renderer);
      return id;
    },
  };
  const reportCommit = devtools.onCommitFiberRoot;
  devtools.onCommitFiberRoot = function onCommitFiberRoot(...commit) {
    roots.add(commit[1]);
    return reportCommit?.apply(this, commit);
  };
  window[reactDevtools] = devtools;

  new MutationObserver((records) => {
    changes += records.length;
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });

  window.captureState = () => {
    const route = window[tanStackRouter]?.state;
    const routing =
      Array.isArray(route?.matches) &&
      (route.matches.length === 0 || route.isLoading || route.status === "pending");
    return {
      time: pageTime(),
      started: Object.keys(document).some((key) => key.startsWith("__reactContainer$")),
      rendering: [...roots].some((root) => root.pendingLanes !== 0),
      loading: document.readyState !== "complete" || document.fonts.status === "loading",
      routing,
      changes,
    };
  };
}

function pageState() {
  return (
    window.captureState?.() ?? { started: false, rendering: false, loading: false, changes: 0 }
  );
}

function settledInRealTime(timeout) {
  return new Promise((done) => {
    const deadline = performance.now() + timeout;
    let frames = 0;
    const check = () => {
      const state = window.captureState?.();
      const idle = state?.started && !state.rendering && !state.loading && !state.routing;
      frames = idle ? frames + 1 : 0;
      if (frames >= 3) done(true);
      else if (performance.now() > deadline) done(false);
      else requestAnimationFrame(check);
    };
    check();
  });
}

function nextFrame() {
  return new Promise((done) => {
    requestAnimationFrame(() => {
      done({
        changes: window.captureState?.().changes ?? 0,
        animations: document.getAnimations().length,
      });
    });
  });
}

function twoFrames() {
  return new Promise((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  });
}

const nothingMore = () => Promise.resolve();

const justCommitted = { started: false, rendering: false, loading: true, changes: 0 };

function ready(state) {
  return state.started && !state.rendering && !state.loading && !state.routing;
}

function same(before, after) {
  return ready(before) === ready(after) && before.changes === after.changes;
}

// why: A navigation in the middle of a read throws away the page the read ran in.
async function read(page, attempts = 3) {
  try {
    return await page.evaluate(pageState);
  } catch (error) {
    if (attempts <= 1) throw error;
    await delay(breather);
    return read(page, attempts - 1);
  }
}

export function simulatedPace({ page, clock }, { animates = false } = {}) {
  let settled;

  // why: Chrome moves a page's animations only when it draws a frame, and the simulated clock
  // passes a second in about a millisecond, so no frame falls inside a wait. A transition would
  // start after the wait that was meant to show it, and an element that leaves when its
  // animation ends would never leave. Frames are drawn after each action and before the page is
  // read, until one changes nothing. A capture that keeps animations also draws one each quarter
  // of a simulated second, so an animation that starts when another ends starts close to on time.
  async function drawn() {
    const frame = page.evaluate(nextFrame).catch(() => undefined);
    return (await within(frameLimit, frame)) ? frame : undefined;
  }

  async function still(before, left = frameBudget) {
    const frame = await drawn();
    if (frame === undefined || left === 0) return;
    const unchanged = before?.changes === frame.changes && before?.animations === frame.animations;
    if (!unchanged) await still(frame, left - 1);
  }

  async function animated(milliseconds) {
    await clock.advance(Math.min(milliseconds, frameSlice));
    await drawn();
    if (milliseconds > frameSlice) await animated(milliseconds - frameSlice);
  }

  const elapsed = animates ? animated : clock.advance;

  async function elapsedUntilStill(milliseconds) {
    await elapsed(milliseconds);
    await still();
  }

  // why: The simulated clock runs while a large script still compiles off the main thread, so
  // five simulated seconds can pass before React starts. A page gets two real seconds to start.
  async function caughtUp(state, giveUpAt, slices = 0) {
    if (ready(state)) return state;
    if (slices < sliceLimit) {
      await elapsed(slice);
      if (slices >= unhurriedSlices) await delay(breather);
      return caughtUp(await read(page), giveUpAt, slices + 1);
    }
    if (state.started || Date.now() >= giveUpAt) return state;
    await delay(patientPoll);
    const later = await read(page);
    return caughtUp(later, giveUpAt, later.started ? 0 : slices);
  }

  async function settle(from, rounds = settleRounds) {
    if (from === undefined) await still();
    const state = await caughtUp(from ?? (await read(page)), Date.now() + patience);
    if (!ready(state)) return state;
    if (from === justCommitted) {
      const loadingLag = Date.now() - state.time;
      if (loadingLag > 0) await passed(loadingLag);
    }
    await elapsedUntilStill(settleTime);
    const later = await read(page);
    settled = later;
    return ready(later) || rounds <= 1 ? later : settle(later, rounds - 1);
  }

  // why: Work that finishes off the main thread, such as a lazy chunk compiling, can land after
  // the clock stopped. If the page changed while the screenshot was taken, it is taken again.
  async function shot(take, left = retakes) {
    const before = settled ?? (await read(page));
    settled = undefined;
    await take();
    if (left === 0 || same(before, await read(page))) return;
    await settle();
    await shot(take, left - 1);
  }

  async function visible(locator, timeout, waited = 0) {
    if (await locator.isVisible()) return;
    if (waited >= timeout) {
      throw new Error(`not visible after ${timeout / 1000} simulated seconds`);
    }
    await elapsedUntilStill(waitSlice);
    if (waited >= unhurriedSlices * slice) await delay(breather);
    await visible(locator, timeout, waited + waitSlice);
  }

  // why: The clock gives up on a page that does not get through a grant in three real seconds,
  // and a busy page needs longer than that for a long wait. A wait passes one second at a time.
  async function passed(milliseconds) {
    if (milliseconds <= 0) return;
    await elapsed(Math.min(milliseconds, settleTime));
    await passed(milliseconds - settleTime);
  }

  async function keepTime(waiting) {
    if (!waiting()) return;
    await elapsed(waitSlice);
    await delay(breather);
    await keepTime(waiting);
  }

  return {
    async load(url, committed = nothingMore) {
      const heard = clock.nextNavigation();
      await page.goto(url, { waitUntil: "commit" });
      await Promise.all([within(commitHeardLimit, heard), committed()]);
      clock.startOver();
      const state = await settle(justCommitted);
      if (ready(state)) return undefined;
      if (state.loading && clock.gaveUpOnNetwork()) throw new PageStalled(neverLoaded);
      return state.started ? stillRendering : neverStarted;
    },
    settle: () => settle(),
    shot,
    snap: (take) => take(),
    // why: Chrome ends a grant before it runs a timer due at the grant's last millisecond, so a
    // wait of three seconds would show two ticks of a one-second interval. One more millisecond
    // runs that timer.
    async wait(milliseconds) {
      settled = undefined;
      await still();
      await passed(milliseconds + 1);
      await still();
    },
    async waitFor(locator, timeout) {
      settled = undefined;
      await visible(locator, timeout);
    },

    // why: The clock stands still between steps, and a Playwright call that retries on a timer
    // would wait forever. If a call has not finished after a moment, the clock runs until it has.
    async during(work) {
      settled = undefined;
      let waiting = true;
      const outcome = work().finally(() => {
        waiting = false;
      });
      if (!(await within(stalledAfter, outcome))) await keepTime(() => waiting);
      return outcome;
    },
  };
}

export function realPace(page) {
  return {
    async load(url, committed = nothingMore) {
      await page.goto(url, { waitUntil: "load" });
      await committed();
      const settled = await page.evaluate(settledInRealTime, realTimeLimit);
      return settled ? undefined : `The page did not settle within ${realTimeLimit} ms.`;
    },
    settle: () => page.evaluate(twoFrames),
    shot: (take) => take(),
    snap: (take) => take(),
    wait: (milliseconds) => page.waitForTimeout(milliseconds),
    waitFor: (locator, timeout) => locator.waitFor({ timeout }),
    during: (work) => work(),
  };
}
