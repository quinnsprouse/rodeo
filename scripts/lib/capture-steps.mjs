import { writeFileSync } from "node:fs";

import { firstLine, loggedAs, PageStalled, within } from "#tooling/capture-clock";
import { inspect } from "#tooling/capture-inspect";
import { describeTarget, suggest, listTargets } from "#tooling/capture-targets";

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
  return {
    beyondViewport,
    clip: {
      x: Math.floor(x + scrollX),
      y: Math.floor(y + scrollY),
      width: width ? Math.ceil(right + scrollX) - Math.floor(x + scrollX) : 0,
      height: height ? Math.ceil(bottom + scrollY) - Math.floor(y + scrollY) : 0,
      scale: 1,
    },
  };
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
    if (error instanceof PageStalled) {
      throw new PageStalled(`${flag} ${target}: ${firstLine(error)}`, { cause: error });
    }
    const reason =
      selector !== undefined && (await matchesNothing(page, selector))
        ? "no element matches this selector."
        : firstLine(error);
    throw Object.assign(new Error(`${flag} ${target}: ${reason}`, { cause: error }), { selector });
  }
}

async function shown({ page, pace, request }, selector, timeout = stepTimeout) {
  const locator = page.locator(selector);
  if (request.strict) {
    const count = await locator.count();
    if (count > 1) throw new Error(count + " matches. Choose one element.");
  }
  const element = request.strict ? locator : locator.first();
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
  return area.clip;
}

function focusName() {
  const node = document.activeElement;
  if (!node || node === document.body) return null;
  const label =
    node.getAttribute("aria-label") || node.labels?.[0]?.innerText || node.innerText || node.id;
  return (
    (node.getAttribute("role") || node.localName) +
    " " +
    JSON.stringify((label ?? "").trim().slice(0, 100))
  );
}

async function checkpoint(run, file, shot) {
  const { request, pace, page } = run;
  if (!request.save) return;
  const root = await shown(run, request.of ?? "body");
  const [tree, focus] = await pace.during(() =>
    Promise.all([
      root.ariaSnapshotJSON({ boxes: true, timeout: stepTimeout }),
      page.evaluate(focusName),
    ]),
  );
  run.checkpoints.push({ file, shot, tree, focus });
}

async function shootNow(run, label) {
  const file = `${run.base}-${label}.png`;
  await shoot(run, file);
  run.files.push(file);
  await checkpoint(run, file, label);
}

const onElement = {
  "scroll-to": (element) => element.evaluate(scrollToNode),
  click: (element) => element.click({ timeout: stepTimeout }),
  hover: (element) => element.hover({ timeout: stepTimeout }),
};

async function act(run, action, selector) {
  const element = await shown(run, selector);
  await onPage(run, () => onElement[action](element), element);
}

async function onPage(run, work, element) {
  if (run.motion) await run.motion.during(run.index, work, element);
  else await run.pace.during(work);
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
  expect: async (run, target) => {
    const element = run.page.locator(target);
    await run.pace.waitFor(element, waitTimeout);
  },
  shot: shootNow,
};

const takesNoSelector = new Set(["press", "shot"]);

function isTimedWait(step) {
  return step?.action === "wait" && isCount(step.target);
}

// why: A step is followed by a simulated second for the page to settle. A timed wait right
// after a step takes that second's place, so the wait counts from the step and a short one can
// show an animation part of the way through.
function runStep(run, { action, target }, next, index) {
  run.progress.doing = `running --${action} ${target}`;
  const selector = takesNoSelector.has(action) || isCount(target) ? undefined : target;
  const settle = isTimedWait(next) ? () => Promise.resolve() : () => run.pace.settle();
  const step = () => steps[action]({ ...run, settle, index }, target);
  return attempt(
    run,
    `step ${index + 1}/${run.request.steps.length} --${action}`,
    target,
    step,
    selector,
  );
}

function runSteps(run) {
  const { steps: asked } = run.request;
  return asked.reduce(
    (earlier, step, index) => earlier.then(() => runStep(run, step, asked[index + 1], index)),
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

async function readTree(run) {
  const { request, pace } = run;
  const scope = request.of ?? "body";
  const root = await shown(run, scope);
  if (request.targets) {
    const tree = await pace.during(() => root.ariaSnapshotJSON({ timeout: stepTimeout }));
    await listTargets(run, scope, tree);
  }
  if (request.snapshot) return pace.during(() => root.ariaSnapshot({ timeout: stepTimeout }));
  return undefined;
}

async function explainTarget(run, selector) {
  try {
    await inspect(run, selector);
  } catch {
    const options = await suggest(run.page, selector).catch(() => []);
    if (options.length) run.add("suggestions", options, options.map(describeTarget));
  }
}

async function failed(run, error) {
  if (error instanceof PageStalled) throw error;
  const { page, request } = run;
  const result = { failure: firstLine(error) };
  if (error.selector) await explainTarget(run, error.selector);
  if (request.snapshot || request.targets) {
    const matched =
      request.of &&
      (await page
        .locator(request.of)
        .first()
        .isVisible()
        .catch(() => false));
    const scope = matched ? request.of : "body";
    const element = page.locator(scope).first();
    if (request.snapshot)
      result.snapshot = await element.ariaSnapshot({ timeout: 700 }).catch(() => undefined);
    if (request.targets) {
      const tree = await element.ariaSnapshotJSON({ timeout: 700 }).catch(() => []);
      await listTargets(run, scope, tree);
    }
  }
  return result;
}

export async function interact(run) {
  try {
    await runSteps(run);
    const { request, progress } = run;
    progress.doing = "reading the page";
    const value = await evaluated(run, request.evaluate);
    if (request.inspect)
      await attempt(run, "--inspect", request.inspect, () => inspect(run), request.inspect);
    const snapshot =
      request.snapshot || request.targets
        ? await attempt(run, "--snapshot", request.of ?? "body", () => readTree(run), request.of)
        : undefined;
    return { evaluated: value, snapshot };
  } catch (error) {
    return failed(run, error);
  }
}

export async function finish(run, result) {
  let file = run.base + ".png";
  try {
    run.clip = await shoot(run, file);
  } catch (error) {
    if (!run.request.of || !error.selector) throw error;
    if (!result.failure) Object.assign(result, await failed(run, error));
    file = run.base + "-viewport.png";
    await shoot({ ...run, request: { ...run.request, of: undefined, fullPage: false } }, file);
    run.add("fallback", "viewport", ["Saved the viewport because the crop was unavailable."]);
  }
  run.files.push(file);
  run.image = file;
  if (!result.failure) await checkpoint(run, file, null);
}
