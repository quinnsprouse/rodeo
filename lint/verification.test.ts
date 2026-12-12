import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vite-plus/test";

import { optionsFor } from "#tooling/verification-options";

import { repoRoot, withSandbox } from "./harness";

const sandbox = withSandbox();
const verifier = join(repoRoot, "scripts/verify.mjs");

function fixture() {
  const cwd = sandbox.temporary("rodeo-verify-");
  const root = join(cwd, ".scratch/verify");

  function save(name: string, outcomes: Record<string, string>, suite = "same") {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    const outputDir = join(cwd, "other-worktree", name, "artifacts");
    mkdirSync(join(dir, "artifacts", "site"), { recursive: true });
    writeFileSync(join(dir, "artifacts", "site", "final.png"), "trial screenshot");
    const attachments = [
      { name: "screenshot", path: join(outputDir, "site", "final.png") },
      { name: "trace", path: join(outputDir, "site", "trace.zip") },
    ];
    const specs = Object.entries(outcomes).map(([title, status]) => ({
      title,
      file: "site.spec.ts",
      line: 9,
      tests: [{ projectName: "chromium", status, results: [{ attachments }] }],
    }));
    const report = {
      config: { projects: [{ outputDir }] },
      suites: [{ specs: [], suites: [{ title: "dark", line: 2, specs }] }],
      errors: [],
    };
    writeFileSync(join(dir, "playwright.json"), JSON.stringify(report));
    writeFileSync(
      join(dir, "run.json"),
      JSON.stringify({
        suite,
        build: "private-id",
        plan: { seed: 1248, steps: 12 },
        command: "run",
        effort: { tokens: 42, calls: 71, minutes: 11, interventions: 3 },
      }),
    );
    return dir;
  }

  function verify(...args: string[]) {
    return spawnSync(process.execPath, [verifier, ...args], { cwd, encoding: "utf8" });
  }

  function trialDirectory() {
    const name = readdirSync(root).find((file) => file.startsWith("trial-"));
    if (!name) throw new Error("No trial directory was written.");
    return join(root, name);
  }

  return { save, verify, trialDirectory };
}

it("rejects unsafe labels, repeated runs and unbounded or irrelevant exploration options", () => {
  expect(() => optionsFor(["run", "--save", "../report"])).toThrow("letters");
  expect(() => optionsFor(["review", "../report"])).toThrow("letters");
  expect(() => optionsFor(["compare", "a", "a"])).toThrow("distinct");
  expect(() => optionsFor(["evaluate", "one"])).toThrow("distinct");
  expect(() => optionsFor(["features", "--save", "name"])).toThrow("--save");
  expect(() => optionsFor(["explore", "--steps", "101"])).toThrow("--steps");
  expect(() => optionsFor(["explore", "--seed", "1.5"])).toThrow("--seed");
  expect(() => optionsFor(["explore", "--steps", "0"])).toThrow("--steps");
  expect(() => optionsFor(["perf", "--steps", "3"])).toThrow("Only explore");
  expect(() => optionsFor(["run", "--tokens", "200"])).toThrow("--save");
  expect(optionsFor(["run", "--save", "trial", "--calls", "9"])).toMatchObject({
    effort: { calls: 9 },
  });
  expect(() => optionsFor(["run", "--save", "trial", "--calls", "-2"])).toThrow("--calls");
});

it("orders open failures by recurrence and drops fixed failures from maintenance", () => {
  const { save, verify } = fixture();
  save("before", { fixed: "unexpected", persistent: "unexpected", newBug: "expected" });
  save("after", { newBug: "unexpected", fixed: "expected", persistent: "unexpected" });

  const diff = verify("compare", "before", "after");
  expect(diff).toMatchObject({ status: 0, stderr: "" });
  expect(diff.stdout).toMatch(/Fixed .*dark › fixed/);
  expect(diff.stdout).toMatch(/Regression .*newBug/);
  expect(diff.stdout).toMatch(/Still failing .*persistent/);

  const review = verify("review", "before", "after");
  expect(review).toMatchObject({ status: 0, stderr: "" });
  expect(review.stdout).toMatch(/persistent[\s\S]*newBug/);
  expect(review.stdout).not.toContain("fixed");
  expect(review.stdout).toContain("npm run verify -- run site.spec.ts:9");
  expect(review.stdout).toContain(
    join(".scratch", "verify", "after", "artifacts", "site", "trace.zip"),
  );
  expect(review.stdout).not.toContain("other-worktree");
  expect(review.stdout).toContain("2 checks to investigate, 1 now passing");
});

it("shows changed screenshots even when the same checks pass", () => {
  const { save, verify } = fixture();
  const base = save("before", { theme: "expected" });
  const next = save("after", { theme: "expected" });
  expect(verify("compare", "before", "after").stdout).not.toContain("Inspect changed");
  const image = join("artifacts", "site", "final.png");
  writeFileSync(join(next, image), "changed theme");
  const comparison = verify("compare", "before", "after");
  expect(comparison.status).toBe(0);
  expect(comparison.stdout).toContain("1 passing in both runs");
  expect(comparison.stdout).toContain(join(base, image));
  expect(comparison.stdout).toContain(join(next, image));
});

it("preserves missing and skipped checks and refuses to score different suites together", () => {
  const { save, verify } = fixture();
  save("base", { removed: "unexpected", pending: "unexpected" });
  save("next", { pending: "skipped" });
  save("altered", { pending: "skipped" }, "changed");
  const diff = verify("compare", "base", "next");
  expect(diff.stdout).toContain("Absent from second run");
  expect(diff.stdout).toContain("unexpected → skipped");
  expect(diff.stdout).not.toContain("Fixed");
  expect(verify("evaluate", "base", "next").status).toBe(2);
  expect(verify("evaluate", "next", "altered").status).toBe(2);
});

it("rejects an incomplete trial or a different way of running the same tests", () => {
  const { save, verify } = fixture();
  const left = save("left", { theme: "expected" });
  const right = save("right", { theme: "expected" });
  const evaluate = () => verify("evaluate", "left", "right");
  const meta = { suite: "same", plan: { seed: 1248, steps: 12 } };
  writeFileSync(join(right, "run.json"), JSON.stringify({ ...meta, command: "explore" }));
  expect(evaluate().status).toBe(2);
  writeFileSync(
    join(right, "run.json"),
    JSON.stringify({ ...meta, command: "run", plan: { seed: 7, steps: 12 } }),
  );
  expect(evaluate().status).toBe(2);
  for (const invalid of [
    {},
    { ...meta, command: "run", plan: { seed: 0, steps: 12 } },
    { ...meta, command: "run", plan: { seed: 1248, steps: 101 } },
  ]) {
    for (const dir of [left, right]) writeFileSync(join(dir, "run.json"), JSON.stringify(invalid));
    expect(evaluate().status).toBe(2);
  }
});

it("keeps trial identities out of the scorecards and protects existing evidence", () => {
  const { save, verify, trialDirectory } = fixture();
  save("variantA", { copy: "expected" });
  save("variantB", { copy: "unexpected" });
  expect(verify("run", "--save", "variantA").stderr).toContain("already exists");
  const result = verify("evaluate", "variantA", "variantB");
  expect(result).toMatchObject({ status: 0, stderr: "" });
  const trial = trialDirectory();
  expect(result.stdout).not.toMatch(/variant|private-id|tokens|calls|minutes|interventions/);
  const review = join(trial, "review");
  expect(readdirSync(review).toSorted()).toEqual(["candidate-1", "candidate-2"]);
  const scores = ["candidate-1", "candidate-2"].map((name) =>
    readFileSync(join(review, name, "score.json"), "utf8"),
  );
  expect(scores.join("")).not.toContain("variant");
  expect(scores.join("")).not.toContain("other-worktree");
  expect(scores.join("")).toContain("test-1-1.png");
  expect(readFileSync(join(review, "candidate-1", "test-1-1.png"), "utf8")).toBe(
    "trial screenshot",
  );
  expect(scores.join("")).not.toMatch(
    /private-id|effort|tokens|calls|minutes|interventions|trace\.zip/,
  );
  expect(scores.join("")).toContain('"passed": 0');
  expect(scores.join("")).toContain('"passed": 1');
  const key = readFileSync(join(trial, "key.json"), "utf8");
  expect(key).toContain("variantA");
  expect(key).toContain("variantB");
  expect(key).toContain('"tokens": 42');
  expect(key).toContain('"calls": 71');
});
