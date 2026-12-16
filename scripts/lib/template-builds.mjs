import assert from "node:assert/strict";
import {
  appendFileSync,
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

import { parse } from "node-html-parser";

import { exampleFeatureDirectory, workerOutput } from "#tooling/project";
import { startBuiltServer } from "#tooling/server";

const serverSecret = "example-feature-e2e-secret";
const defaultWorker = join(workerOutput, "v1", "workers", "default");

export function provePushBuild(appRoot, runNpm, runGitHook) {
  runNpm(["run", "test:e2e:install"]);
  const worker = join(appRoot, defaultWorker);
  const obsolete = join(worker, "assets", "previous-build.txt");
  mkdirSync(dirname(obsolete), { recursive: true });
  writeFileSync(obsolete, "from a previous build");
  runGitHook("pre-push");
  assert.equal(existsSync(join(worker, "bundle", "index.js")), true);
  assert.equal(existsSync(obsolete), false, "The build kept an obsolete public file");
  writeFileSync(obsolete, "from a different build");
  runNpm(["run", "verify", "--", "perf", "--save", "starter"]);
  assert.equal(existsSync(obsolete), false, "The cached build kept an obsolete public file");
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
  appendFileSync(join(appRoot, "e2e", "worker.env"), `JOURNEY_SECRET=${serverSecret}\n`);
}

function assertSecretStaysAtRuntime(appRoot) {
  const output = join(appRoot, workerOutput);
  const files = globSync("**/*", { cwd: output, withFileTypes: true }).filter((file) =>
    file.isFile(),
  );
  assert.ok(files.length > 0, "No built Worker files to inspect");
  for (const file of files) {
    const path = join(file.parentPath, file.name);
    assert.ok(
      !readFileSync(path).includes(serverSecret),
      `The test secret was bundled into ${path}`,
    );
  }
}

export function proveExampleFeature(appRoot, held, runNpm) {
  addTheExampleFeature(appRoot, held);
  runNpm(["run", "check:push"]);
  assertSecretStaysAtRuntime(appRoot);
  const list = runNpm(["run", "verify", "--", "features"], { capture: true });
  assert.match(list.stdout, /captured-theme\.spec\.ts:\d+:\d+ .*mobile light/);
  assert.match(list.stdout, /captured-theme\.spec\.ts:\d+:\d+ .*desktop light/);
  assert.match(list.stdout, /journey\.spec\.ts:\d+:\d+ .*the signed visit streams/);
  const load = runNpm(["run", "verify", "--", "perf", "--save", "journey"]);
  assert.match(load.stdout, /\/journey\/rider +jsBytes=\d+/);
}
