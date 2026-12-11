import { chmodSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { delimiter, dirname, join } from "node:path";
import { stripVTControlCharacters } from "node:util";

import { beforeAll, describe, expect, it } from "vite-plus/test";

import { explainDiagnostics, lintHints } from "#tooling/lint-hints";
import { scratchDirectory } from "#tooling/project";
import { run } from "#tooling/run";
import { tailwindClassesTheThemeReplaced } from "#tooling/theme-classes";

import { lintConfig } from "./config";
import { repoRoot, withSandbox } from "./harness";

const require = createRequire(import.meta.url);
const vp = join(dirname(require.resolve("vite-plus/package.json")), "bin/vp");
const searchPath = process.env.PATH ?? "";
const plainOutput = { ...process.env, CI: "1", FORCE_COLOR: "0", NO_COLOR: "1" };
const writtenClasses = Object.keys(tailwindClassesTheThemeReplaced).map((name) => `md:${name}`);
const unknownClassesHint = `shadcn(no-unknown-classes): ${lintHints["shadcn(no-unknown-classes)"]}`;

function configuredRule(code: string) {
  const [, plugin = "", rule = ""] = /^([a-z0-9-]+)\((.+)\)$/.exec(code) ?? [];
  return plugin === "eslint" ? rule : `${plugin}/${rule}`;
}

function reportsAnError(setting: unknown) {
  return (Array.isArray(setting) ? setting[0] : setting) === "error";
}

function probeSource(classes: string[]) {
  return `export function Probe() {\n  return <p className="${classes.join(" ")}">Ready</p>;\n}\n`;
}

function themeClassFor(written: string) {
  const [utility = written, ...variants] = written.split(":").toReversed();
  const replaced: Record<string, string> = tailwindClassesTheThemeReplaced;
  return [...variants.toReversed(), replaced[utility]].join(":");
}

async function vpOutput(args: string[]) {
  const { output } = await run(process.execPath, [vp, ...args], {
    cwd: repoRoot,
    env: plainOutput,
  });
  return output;
}

const sandboxes = withSandbox();
let probeDirectory = "";
let probe = "";
let hookLint = "";
let stopCheck = "";

beforeAll(async () => {
  probeDirectory = sandboxes.directory(
    join(repoRoot, scratchDirectory, `lint-hints-${process.pid}`),
  );
  probe = join(probeDirectory, "probe.tsx");
  writeFileSync(probe, probeSource(writtenClasses));
  [hookLint, stopCheck] = await Promise.all([
    vpOutput(["lint", "--no-ignore", probe]),
    vpOutput(["check", "--no-error-on-unmatched-pattern", probe]),
  ]);
}, 60_000);

describe("Lint hints", () => {
  it("explain only rules that lint/config.ts turns on", () => {
    const rules: Record<string, unknown> = lintConfig.rules;
    expect(
      Object.keys(lintHints).filter((code) => !reportsAnError(rules[configuredRule(code)])),
      "Delete each hint listed here from scripts/lib/lint-hints.mjs, or fix its rule name. A hint for a rule that is off never reaches an agent.",
    ).toEqual([]);
  });

  it("follow lint output with the hint for each rule it reports, once", () => {
    const output = [
      "src/a.tsx:2:1: error shadcn(no-unknown-classes): Unknown class text-sm.",
      "src/a.tsx:3:1: error shadcn(no-unknown-classes): Unknown class rounded-md.",
      "  x eslint(complexity): Function has a complexity of 24.",
    ].join("\n");

    expect(explainDiagnostics(output).hints.trim().split("\n")).toEqual([
      "What these rules mean in this repo:",
      `eslint(complexity): ${lintHints["eslint(complexity)"]}`,
      unknownClassesHint,
    ]);
  });

  it("add nothing to output that reports no rule with a hint", () => {
    const output = "src/a.tsx:2:1: error eslint(no-alert): Unexpected alert.";
    expect(explainDiagnostics(output)).toEqual({ output, hints: "" });
  });

  it.for([
    { name: "the post-edit hook's lint", output: () => hookLint },
    { name: "the stop hook's and npm run check's vp check", output: () => stopCheck },
  ])("name the theme's class in place of lint's guess in $name", ({ output }) => {
    const raw = output();
    const { output: styled, hints } = explainDiagnostics(raw);
    const explained = stripVTControlCharacters(styled);

    expect(raw).toContain("shadcn(no-unknown-classes)");
    expect(explained).not.toContain("Did you mean");
    for (const written of writtenClasses) {
      expect(explained).toContain(
        `"${written}" is not a class this project's Tailwind knows, so no CSS is generated for it. The theme replaced it: use "${themeClassFor(written)}".`,
      );
    }
    expect(styled.split("\u001b").length, "The rewrite dropped a color code.").toBe(
      raw.split("\u001b").length,
    );
    expect(styled.split("\n").length).toBe(raw.split("\n").length);
    expect(explained).toContain("probe.tsx:2:");
    expect(hints.split(unknownClassesHint).length).toBe(2);
  });

  it("suggest classes that lint accepts", async () => {
    const explained = stripVTControlCharacters(explainDiagnostics(hookLint).output);
    const suggested = [...explained.matchAll(/use "([^"]+)"\.$/gm)].map(
      ([, replacement = ""]) => replacement,
    );
    expect(suggested.toSorted()).toEqual(writtenClasses.map(themeClassFor).toSorted());

    writeFileSync(probe, probeSource(suggested));
    expect(await vpOutput(["lint", "--no-ignore", "--format", "unix", probe])).not.toContain(
      "probe.tsx",
    );
  });

  it("rewrite npm run check's stream and keep its exit code", async () => {
    const binDirectory = sandboxes.directory(join(probeDirectory, "bin"));
    const fakeVp = join(binDirectory, "vp");
    const [written = ""] = writtenClasses;
    const diagnostic = `  x shadcn(no-unknown-classes): "${written}" is not a class this project's Tailwind knows, so no CSS is generated for it. Did you mean "text-m"?`;
    writeFileSync(
      fakeVp,
      [
        "#!/usr/bin/env node",
        `const line = ${JSON.stringify(diagnostic)};`,
        "process.stdout.write(line.slice(0, 40));",
        "setImmediate(() => {",
        "  process.stdout.write(`${line.slice(40)}\\n   ,-[src/a.tsx:2:23]\\n`);",
        "  process.stderr.write('error: Lint or type issues found\\n');",
        "  process.exitCode = 3;",
        "});",
      ].join("\n"),
    );
    chmodSync(fakeVp, 0o755);

    const { status, stdout, stderr } = await run(
      process.execPath,
      [join(repoRoot, "scripts", "run-verification.mjs"), "verify:fast"],
      {
        cwd: repoRoot,
        env: { ...plainOutput, PATH: `${binDirectory}${delimiter}${searchPath}` },
      },
    );

    expect(status).toBe(3);
    expect(stderr).toBe("error: Lint or type issues found\n");
    expect(stdout).toBe(
      [
        `  x shadcn(no-unknown-classes): "${written}" is not a class this project's Tailwind knows, so no CSS is generated for it. The theme replaced it: use "${themeClassFor(written)}".`,
        "   ,-[src/a.tsx:2:23]",
        "",
        "What these rules mean in this repo:",
        unknownClassesHint,
        "",
      ].join("\n"),
    );
  });
});
