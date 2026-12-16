import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { workerOutput } from "#tooling/project";
import { reservePort } from "#tooling/server";
import { optionsFor, usage } from "#tooling/verification-options";
import {
  compare,
  evaluate,
  printMeasurements,
  readRun,
  review,
} from "#tooling/verification-results";

const storage = resolve(".scratch/verify");
const playwright = fileURLToPath(import.meta.resolve("@playwright/test/cli"));

function execute(args, variables = {}) {
  const child = spawnSync(process.execPath, args, {
    env: { ...process.env, ...variables },
    stdio: "inherit",
  });
  if (child.error) throw child.error;
  return child.status ?? 1;
}

function digest(patterns) {
  const files = globSync(patterns, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .toSorted();
  const hash = createHash("sha256");
  for (const path of files) {
    const contents = readFileSync(path);
    hash.update(path).update("\0").update(String(contents.length)).update("\0").update(contents);
  }
  return hash.digest("hex");
}

function newRun(name) {
  mkdirSync(storage, { recursive: true });
  if (!name) return mkdtempSync(join(storage, "perf-"));
  const dir = join(storage, name);
  mkdirSync(dir);
  return dir;
}

async function check({ command, selection, save, effort, plan }) {
  if (command === "features") {
    return execute([playwright, "test", "--list", "--reporter=list", ...selection]);
  }
  if (save && existsSync(join(storage, save))) {
    throw new Error(`Run ${save} already exists. Choose another name to keep both.`);
  }
  const build = execute(["scripts/run-verification.mjs", "--ignore-depends-on", "verify:build"]);
  if (build !== 0) return build;

  const dir = save || command === "perf" ? newRun(save) : undefined;
  const args = [playwright, "test", ...selection];
  const env = {
    E2E_PORT: process.env.E2E_PORT ?? String(await reservePort()),
    RODEO_EVIDENCE: dir ? command : "",
    RODEO_SEED: String(plan.seed),
    RODEO_STEPS: String(plan.steps),
  };
  if (dir) {
    args.push("--reporter=list,json", "--output", join(dir, "artifacts"));
    env.PLAYWRIGHT_JSON_OUTPUT_FILE = join(dir, "playwright.json");
    const metadata = {
      build: digest([`${workerOutput}/**/*`]),
      suite: digest(["e2e/**/*", "playwright.config.ts", "scripts/lib/exploration.mjs"]),
      plan,
      effort,
      command,
    };
    writeFileSync(join(dir, "run.json"), JSON.stringify(metadata));
  }
  if (command === "explore") {
    console.log(`Replay with npm run verify -- explore --seed ${plan.seed} --steps ${plan.steps}`);
  }
  const code = execute(args, env);
  if (dir && existsSync(env.PLAYWRIGHT_JSON_OUTPUT_FILE)) {
    const run = readRun(storage, basename(dir));
    console.log(`Saved ${run.name} for build ${run.build.slice(0, 12)} in ${dir}`);
    printMeasurements(run);
  }
  return code;
}

async function main() {
  const options = optionsFor(process.argv.slice(2));
  if (options.command === "help") {
    console.log(usage);
    return 0;
  }
  if (!options.runs) return check(options);
  const runs = options.runs.map((name) => readRun(storage, name));
  if (options.command === "evaluate") return evaluate(storage, runs);
  if (options.command === "compare") return compare(runs[0], runs[1]);
  return review(runs);
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
