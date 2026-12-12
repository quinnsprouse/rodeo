import { randomInt } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { stripVTControlCharacters } from "node:util";

import { exploration } from "#tooling/exploration";

function read(dir, file) {
  return JSON.parse(readFileSync(join(dir, file), "utf8"));
}

function cases(suite, parents = []) {
  const group = suite.line ? [...parents, suite.title] : parents;
  const current = suite.specs.flatMap((spec) =>
    spec.tests.map((test) => ({
      name: [test.projectName, spec.file, ...group, spec.title].join(" › "),
      location: `${spec.file}:${spec.line}`,
      outcome: test.status,
      failure: test.results.findLast((result) => result.error)?.error.message,
      attachments: test.results.at(-1)?.attachments ?? [],
    })),
  );
  return [...current, ...(suite.suites ?? []).flatMap((child) => cases(child, group))];
}

export function readRun(storage, name) {
  const dir = join(storage, name);
  const report = read(dir, "playwright.json");
  const checks = report.suites.flatMap((suite) => cases(suite));
  if (report.errors.length || !checks.length) {
    throw new Error(`${name} has no tests or a runner error. Inspect ${dir}/playwright.json.`);
  }
  const tests = new Map(checks.map((check) => [check.name, check]));
  if (tests.size !== checks.length) throw new Error(`${name} has duplicate test names.`);
  const pages = checks.flatMap(({ attachments }) =>
    attachments
      .filter(({ name: key }) => key === "first-load")
      .map(({ body }) => {
        const { path, metrics, digest } = JSON.parse(Buffer.from(body, "base64").toString("utf8"));
        if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error(`Invalid screenshot ID for ${path}.`);
        return { path, metrics, digest, screenshot: join(dir, "artifacts", `${digest}.png`) };
      }),
  );
  pages.sort((a, b) => a.path.localeCompare(b.path));
  const output = report.config.projects[0].outputDir;
  return { ...read(dir, "run.json"), name, tests, pages, dir, output };
}

function artifacts(run, test, kind) {
  return test.attachments
    .filter(({ name, path }) => name === kind && path)
    .map(({ path }) => {
      const file = relative(run.output, path);
      if (isAbsolute(file) || file.split(sep).includes("..")) {
        throw new Error(`The ${kind} for ${test.name} is outside the run directory.`);
      }
      return join(run.dir, "artifacts", file);
    });
}

function measured(metrics) {
  return Object.entries(metrics)
    .map(([key, value]) => `${key}=${value ?? "unavailable"}`)
    .join("  ");
}

export function printMeasurements(run) {
  for (const { path, metrics, screenshot } of run.pages) {
    console.log(`${path}  ${measured(metrics)}\n  ${screenshot}`);
  }
}

function comparePages(before, after) {
  const previous = new Map(before.pages.map((page) => [page.path, page]));
  for (const page of after.pages) {
    const base = previous.get(page.path);
    if (!base) {
      console.log(`New measurement  ${page.path}  ${measured(page.metrics)}`);
      continue;
    }
    previous.delete(page.path);
    console.log(`\n${page.path}`);
    for (const [key, value] of Object.entries(page.metrics)) {
      const prior = base.metrics[key];
      if (prior == null || value == null) {
        console.log(`  ${key} unavailable`);
      } else {
        const change = value - prior;
        console.log(`  ${key}  ${prior} → ${value} (${change > 0 ? "+" : ""}${change})`);
      }
    }
    console.log(
      base.digest === page.digest
        ? "  Identical screenshot"
        : `  Inspect changed screenshots\n  ${base.screenshot}\n  ${page.screenshot}`,
    );
  }
  for (const path of previous.keys()) console.log(`Missing measurement  ${path}`);
}

function changeFor(prior, next) {
  if (!prior) return next === "expected" ? "Added" : `Added (${next})`;
  if (!next) return "Absent from second run";
  if (prior === "unexpected" && next === "expected") return "Fixed";
  if (prior === "unexpected" && next === "unexpected") return "Still failing";
  if (prior === "expected" && next === "unexpected") return "Regression";
  if (prior === "expected" && next === "expected") return undefined;
  return `${prior} → ${next}`;
}

function compareScreenshots(before, after, previous, next) {
  const original = artifacts(before, previous, "screenshot");
  const current = artifacts(after, next, "screenshot");
  if (
    original.length === current.length &&
    original.every((file, index) => readFileSync(file).equals(readFileSync(current[index])))
  )
    return;
  console.log(`Inspect changed screenshots  ${next.name}`);
  for (const file of [...original, ...current]) console.log(`  ${file}`);
}

function label(run) {
  return run.build ? `${run.name} [${run.build.slice(0, 12)}]` : run.name;
}

export function compare(before, after) {
  console.log(`${label(before)} → ${label(after)}`);
  if (before.suite !== after.suite || JSON.stringify(before.plan) !== JSON.stringify(after.plan)) {
    console.log(
      "The checks or exploration plan changed. Verify each difference with the same test before attributing it to the app.",
    );
  }
  const names = new Set([...before.tests.keys(), ...after.tests.keys()]);
  let stable = 0;
  for (const name of names) {
    const previous = before.tests.get(name);
    const next = after.tests.get(name);
    const change = changeFor(previous?.outcome, next?.outcome);
    if (change) console.log(`${change}  ${name}`);
    else stable += 1;
    if (previous && next) compareScreenshots(before, after, previous, next);
  }
  console.log(`${stable} passing in both runs`);
  comparePages(before, after);
  return 0;
}

function replay(run, test) {
  if (run.command === "explore") {
    return `npm run verify -- explore --seed ${run.plan.seed} --steps ${run.plan.steps}`;
  }
  return `npm run verify -- run ${test.location}`;
}

export function review(runs) {
  const failures = new Map();
  const latest = new Map();
  for (const run of runs) {
    for (const test of run.tests.values()) {
      latest.set(test.name, test.outcome);
      if (test.outcome === "expected") continue;
      const history = failures.get(test.name) ?? [];
      history.push({ run, test });
      failures.set(test.name, history);
    }
  }
  const frequent = [...failures.values()]
    .filter(([first]) => latest.get(first.test.name) !== "expected")
    .toSorted((a, b) => b.length - a.length);
  for (const history of frequent) {
    const { run, test } = history.at(-1);
    const labels = history.map((entry) => `${entry.run.name} (${entry.test.outcome})`);
    console.log(`${test.name}\n  ${labels.join(", ")}\n  ${replay(run, test)}`);
    if (test.failure) console.log(`  ${stripVTControlCharacters(test.failure).split("\n")[0]}`);
    for (const path of artifacts(run, test, "trace")) console.log(`  ${path}`);
  }
  console.log(
    `${frequent.length} checks to investigate, ${failures.size - frequent.length} now passing.`,
  );
  return 0;
}

function blindTrial(run, dir) {
  mkdirSync(dir);
  const outcomes = [...run.tests.values()].map((test, index) => {
    const screenshots = artifacts(run, test, "screenshot").map((source, shot) => {
      const file = `test-${index + 1}-${shot + 1}.png`;
      copyFileSync(source, join(dir, file));
      return file;
    });
    return { name: test.name, outcome: test.outcome, screenshots };
  });
  const passed = outcomes.filter(({ outcome }) => outcome === "expected").length;
  const pages = run.pages.map(({ path, metrics, screenshot }, index) => {
    const file = `page-${index + 1}.png`;
    copyFileSync(screenshot, join(dir, file));
    return { path, metrics, file };
  });
  const score = { passed, total: outcomes.length };
  writeFileSync(join(dir, "score.json"), JSON.stringify({ ...score, outcomes, pages }, null, 2));
  return score;
}

function trialSetup({ suite, command, plan, tests }) {
  if (
    typeof suite !== "string" ||
    !suite ||
    !["run", "explore", "perf"].includes(command) ||
    !Number.isInteger(plan?.seed) ||
    !Number.isInteger(plan?.steps)
  )
    throw new Error("Incomplete trial metadata. Save a new run with --save.");
  const names = [...tests.keys()].toSorted((a, b) => a.localeCompare(b));
  return JSON.stringify([command, suite, exploration(plan.seed, plan.steps), names]);
}

export function evaluate(storage, runs) {
  if (new Set(runs.map(trialSetup)).size !== 1) {
    throw new Error(
      "Use the same command, test sources, selection and exploration plan for every trial.",
    );
  }
  const directory = mkdtempSync(join(storage, "trial-"));
  const reviewDirectory = join(directory, "review");
  mkdirSync(reviewDirectory);
  const pool = [...runs];
  const key = {};
  while (pool.length) {
    const [run] = pool.splice(randomInt(pool.length), 1);
    const name = `candidate-${runs.length - pool.length}`;
    key[name] = { run: run.name, effort: run.effort };
    const { passed, total } = blindTrial(run, join(reviewDirectory, name));
    console.log(`${name}  ${passed}/${total}`);
  }
  writeFileSync(join(directory, "key.json"), JSON.stringify(key, null, 2));
  console.log(`Review ${reviewDirectory} before opening ${join(directory, "key.json")}.`);
  return 0;
}
