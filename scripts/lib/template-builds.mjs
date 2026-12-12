import assert from "node:assert/strict";
import { appendFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { parse } from "node-html-parser";

import { exampleFeatureDirectory } from "#tooling/project";
import { startBuiltServer } from "#tooling/server";

const serverSecret = "JOURNEY_SECRET=example-feature-e2e-secret\n";
const serverSecretExample =
  "\n# Signs the visitor name on the journey page. Server only, at least 16 characters.\nJOURNEY_SECRET=\n";

export function provePushBuild(appRoot, runNpm, runGitHook) {
  runNpm(["run", "test:e2e:install"]);
  const obsolete = join(appRoot, ".output", "public", "previous-build.txt");
  mkdirSync(dirname(obsolete), { recursive: true });
  writeFileSync(obsolete, "from a previous build");
  runGitHook("pre-push");
  assert.equal(existsSync(join(appRoot, ".output", "server", "index.mjs")), true);
  assert.equal(existsSync(obsolete), false, "The build kept an obsolete public file");
  runNpm(["run", "verify", "--", "perf", "--save", "starter"]);
  assert.equal(existsSync(obsolete), false, "The cached build restored an obsolete public file");
}

export async function servedHome(root, logFile, whileServing) {
  const server = await startBuiltServer({ root, logFile });
  try {
    const response = await fetch(server.origin);
    const html = parse(await response.text());
    await whileServing?.(server.origin);
    return {
      status: response.status,
      main: html.querySelector("main#main"),
      siteName: html.querySelector('meta[property="og:site_name"]')?.getAttribute("content"),
    };
  } finally {
    await server.stop();
  }
}

export function recordThemeTest(origin, run) {
  const capture = (...args) => run("scripts/capture", [...args, "--origin", origin]);
  try {
    capture(
      "/",
      "--viewport",
      "mobile,desktop",
      "--of",
      'button[aria-label^="Switch to"]',
      "--shot",
      "before",
      "--click",
      'role=banner >> role=button[name="Switch to dark theme"s]',
      "--expect",
      'role=banner >> role=button[name="Switch to light theme"s]',
      "--save",
      "theme",
    );
    capture("--stop");
    capture("--again", "theme", "--test", "e2e/captured-theme.spec.ts");
  } finally {
    capture("--stop");
  }
}

export function holdExample(appRoot, holdingRoot) {
  const held = join(holdingRoot, "example-feature");
  cpSync(join(appRoot, exampleFeatureDirectory), held, { recursive: true });
  return held;
}

function addTheExampleFeature(appRoot, held) {
  cpSync(held, appRoot, { recursive: true });
  rmSync(held, { recursive: true });
  appendFileSync(join(appRoot, ".env.e2e"), serverSecret);
  appendFileSync(join(appRoot, ".env.example"), serverSecretExample);
}

export function proveExampleFeature(appRoot, held, runNpm) {
  addTheExampleFeature(appRoot, held);
  runNpm(["run", "check:push"]);
  const list = runNpm(["run", "verify", "--", "features"], { capture: true });
  assert.match(list.stdout, /captured-theme\.spec\.ts:\d+:\d+ .*mobile light/);
  assert.match(list.stdout, /captured-theme\.spec\.ts:\d+:\d+ .*desktop light/);
  assert.match(list.stdout, /journey\.spec\.ts:\d+:\d+ .*the signed visit streams/);
  const load = runNpm(["run", "verify", "--", "perf", "--save", "journey"]);
  assert.match(load.stdout, /\/journey\/rider +jsBytes=\d+/);
}
