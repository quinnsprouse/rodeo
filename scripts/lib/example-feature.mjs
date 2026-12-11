import assert from "node:assert/strict";
import { appendFileSync, cpSync, rmSync } from "node:fs";
import { join } from "node:path";

import { exampleFeatureDirectory } from "#tooling/project";

const serverSecret = "JOURNEY_SECRET=example-feature-e2e-secret\n";
const serverSecretExample =
  "\n# Signs the visitor name on the journey page. Server only, at least 16 characters.\nJOURNEY_SECRET=\n";

export function holdTheExampleFeature(appRoot, holdingRoot) {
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
  const list = runNpm(["run", "verify", "--", "features", "signed visit"], { capture: true });
  assert.match(list.stdout, /journey\.spec\.ts:\d+:\d+ .*the signed visit streams/);
  const load = runNpm(["run", "verify", "--", "perf", "--save", "journey"]);
  assert.match(load.stdout, /\/journey\/rider +jsBytes=\d+/);
}
