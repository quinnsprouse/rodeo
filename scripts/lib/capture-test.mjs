import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { testProblem } from "#tooling/capture-cli";
import { root, stateDirectory } from "#tooling/capture-endpoint";

function locator(target) {
  const simple = /^role=([a-z]+)\[name=("(?:[^"\\]|\\.)*")(s?)\]$/.exec(target);
  if (!simple) return "page.locator(" + JSON.stringify(target) + ")";
  const [, role, name, exact] = simple;
  return (
    "page.getByRole(" +
    JSON.stringify(role) +
    ",{name:" +
    JSON.stringify(JSON.parse(name)) +
    ",exact:" +
    Boolean(exact) +
    "})"
  );
}

function timed({ action, target }) {
  return action === "wait" && /^\d+$/.test(target);
}

function statement(step) {
  const { action, target } = step;
  const element = locator(target);
  if (action === "shot") return "";
  if (action === "press") return "await page.keyboard.press(" + JSON.stringify(target) + ");";
  if (action === "scroll-to") {
    if (/^\d+$/.test(target))
      return (
        "await page.evaluate(()=>window.scrollTo({top:" + Number(target) + ',behavior:"instant"}));'
      );
    return (
      "await " +
      element +
      '.evaluate(node=>node.scrollIntoView({block:"start",behavior:"instant"}));'
    );
  }
  if (timed(step)) return "await page.clock.runFor(" + Number(target) + ");";
  if (action === "expect" || action === "wait")
    return "await expect(" + element + ").toBeVisible();";
  return "await " + element + "." + action + "();";
}

function suite(request, viewport, scheme) {
  const { steps, route, motion, dpr } = request;
  const title = basename(request.test, ".spec.ts").replaceAll(/[-_]/g, " ");
  const settings = {
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: dpr,
    colorScheme: scheme,
    reducedMotion: motion ? "no-preference" : "reduce",
  };
  return [
    "test.describe(" + JSON.stringify(viewport.name + " " + scheme) + ",()=>{",
    "test.use(" + JSON.stringify(settings) + ");",
    "test(" + JSON.stringify(title) + ",async({page})=>{",
    steps.some(timed) ? "await page.clock.install();" : "",
    "await page.goto(" + JSON.stringify(route) + ");",
    ...steps.map(statement),
    "});",
    "});",
  ]
    .filter(Boolean)
    .join("\n");
}

export function testFile(request) {
  if (!request.test) return undefined;
  const problem = testProblem(request);
  if (problem) throw new Error(problem);
  const file = request.test.startsWith("e2e/")
    ? join(root, request.test)
    : join(stateDirectory, "tests", request.test + ".spec.ts");
  if (existsSync(file)) throw new Error(file + " already exists. Choose a new --test name.");
  return file;
}

export async function writeTest(request, file) {
  const { format } = await import("vite-plus/fmt");
  const suites = request.viewports.flatMap((viewport) =>
    request.schemes.map((scheme) => suite(request, viewport, scheme)),
  );
  const source = ['import {expect,test} from "./fixtures";', ...suites].join("\n\n");
  const { code, errors } = await format(basename(file), source, { printWidth: 100 });
  if (errors.length) throw new Error("Could not format the exported Playwright test.");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, code, { flag: "wx" });
}
