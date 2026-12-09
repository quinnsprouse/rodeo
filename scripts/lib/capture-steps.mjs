import { writeFileSync } from "node:fs";

import { firstLine, loggedAs, PageStalled, within } from "#tooling/capture-clock";

const stepTimeout = 2000;
const waitTimeout = 10_000;
const screenshotLimit = 4000;

function pageArea() {
  const { clientWidth, scrollHeight } = document.documentElement;
  return {
    beyondViewport: true,
    clip: { x: 0, y: 0, width: clientWidth, height: scrollHeight, scale: 1 },
  };
}

function elementArea(node) {
  const { x, y, width, height, right, bottom } = node.getBoundingClientRect();
  const beyondViewport = x < 0 || y < 0 || right > window.innerWidth || bottom > window.innerHeight;
  const offset = beyondViewport ? { x: window.scrollX, y: window.scrollY } : { x: 0, y: 0 };
  return { beyondViewport, clip: { x: x + offset.x, y: y + offset.y, width, height, scale: 1 } };
}

function scrollToOffset(top) {
  window.scrollTo({ top, behavior: "instant" });
}

function scrollToNode(node) {
  node.scrollIntoView({ block: "start", behavior: "instant" });
}

function isCount(target) {
  return /^\d+$/.test(target);
}

async function matchesNothing(page, selector) {
  try {
    return (await page.locator(selector).count()) === 0;
  } catch {
    return false;
  }
}

async function attempt({ page }, flag, target, work, selector) {
  try {
    return await work();
  } catch (error) {
    const reason =
      selector !== undefined && (await matchesNothing(page, selector))
        ? "no element matches this selector. Add --snapshot to list the page's elements."
        : firstLine(error);
    throw new Error(`${flag} ${target}: ${reason}`, { cause: error });
  }
}

async function shown({ page, pace }, selector, timeout = stepTimeout) {
  const element = page.locator(selector).first();
  await pace.waitFor(element, timeout);
  return element;
}

function elementAreaOf(run, selector) {
  return attempt(
    run,
    "--of",
    selector,
    async () => {
      const element = await shown(run, selector);
      const area = await run.pace.during(() => element.evaluate(elementArea));
      if (area.clip.width === 0 || area.clip.height === 0) {
        throw new Error("the element has no size");
      }
      return area;
    },
    selector,
  );
}

function areaOf(run) {
  const { page, request } = run;
  if (request.of !== undefined) return elementAreaOf(run, request.of);
  return request.fullPage ? page.evaluate(pageArea) : { beyondViewport: false };
}

// why: Chrome never answers a screenshot of a page that reloads while it is taken, which the dev
// server asks for when a config file changes.
async function save({ cdp }, file, { beyondViewport, clip }) {
  const shot = cdp.send("Page.captureScreenshot", {
    format: "png",
    optimizeForSpeed: true,
    captureBeyondViewport: beyondViewport,
    ...(clip === undefined ? {} : { clip }),
  });
  shot.catch(loggedAs("A screenshot"));
  if (!(await within(screenshotLimit, shot))) {
    throw new PageStalled(`The screenshot did not finish within ${screenshotLimit / 1000} s.`);
  }
  writeFileSync(file, Buffer.from((await shot).data, "base64"));
}

// why: Capturing beyond the viewport resizes the page for a moment, and a page that reacts to
// its size changes because of it. Only a screenshot inside the viewport can be checked for
// changes.
export async function shoot(run, file) {
  const area = await areaOf(run);
  const take = () => save(run, file, area);
  await (area.beyondViewport ? run.pace.snap(take) : run.pace.shot(take));
}

async function shootNow(run, label) {
  const file = `${run.base}-${label}.png`;
  await shoot(run, file);
  run.files.push(file);
}

const onElement = {
  "scroll-to": (element) => element.evaluate(scrollToNode),
  click: (element) => element.click({ timeout: stepTimeout }),
  hover: (element) => element.hover({ timeout: stepTimeout }),
};

async function act(run, action, selector) {
  const element = await shown(run, selector);
  await run.pace.during(() => onElement[action](element));
  await run.settle();
}

async function onPage(run, work) {
  await run.pace.during(work);
  await run.settle();
}

const steps = {
  "scroll-to": (run, target) =>
    isCount(target)
      ? onPage(run, () => run.page.evaluate(scrollToOffset, Number(target)))
      : act(run, "scroll-to", target),
  click: (run, target) => act(run, "click", target),
  hover: (run, target) => act(run, "hover", target),
  press: (run, key) => onPage(run, () => run.page.keyboard.press(key)),
  wait: (run, target) =>
    isCount(target) ? run.pace.wait(Number(target)) : shown(run, target, waitTimeout),
  shot: shootNow,
};

const takesNoSelector = new Set(["press", "shot"]);

function isTimedWait(step) {
  return step?.action === "wait" && isCount(step.target);
}

// why: A step is followed by a simulated second for the page to settle. A timed wait right
// after a step takes that second's place, so the wait counts from the step and a short one can
// show an animation part of the way through.
function runStep(run, { action, target }, next) {
  run.progress.doing = `running --${action} ${target}`;
  const selector = takesNoSelector.has(action) || isCount(target) ? undefined : target;
  const settle = isTimedWait(next) ? () => Promise.resolve() : () => run.pace.settle();
  const step = () => steps[action]({ ...run, settle }, target);
  return attempt(run, `--${action}`, target, step, selector);
}

function runSteps(run) {
  const { steps: asked } = run.request;
  return asked.reduce(
    (earlier, step, index) => earlier.then(() => runStep(run, step, asked[index + 1])),
    Promise.resolve(),
  );
}

async function evaluated(run, expression) {
  if (expression === undefined) return undefined;
  const value = await attempt(run, "--eval", expression, () =>
    run.pace.during(() => run.page.evaluate(expression)),
  );
  return JSON.stringify(value);
}

function snapshotOf(run) {
  const { snapshot, of } = run.request;
  if (!snapshot) return undefined;
  const scope = of ?? "body";
  return attempt(
    run,
    "--snapshot",
    scope,
    async () => {
      const element = await shown(run, scope);
      return run.pace.during(() => element.ariaSnapshot({ timeout: stepTimeout }));
    },
    scope,
  );
}

export async function interact(run) {
  try {
    await runSteps(run);
    run.progress.doing = "reading --eval and --snapshot";
    return {
      evaluated: await evaluated(run, run.request.evaluate),
      snapshot: await snapshotOf(run),
    };
  } catch (error) {
    return { failure: firstLine(error) };
  }
}
