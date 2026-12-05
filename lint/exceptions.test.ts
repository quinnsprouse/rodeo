import { globSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve } from "node:path";

import { beforeAll, describe, expect, it } from "vite-plus/test";

import { ignoredDirectories, lintableExtensions } from "#tooling/project";

import { lintConfig } from "./config";
import { lintExceptions, oxlintExceptions } from "./exceptions";
import { diagnosticsByFile, repoRoot, runJson, withSandbox } from "./harness";

const require = createRequire(import.meta.url);
const vp = join(dirname(require.resolve("vite-plus/package.json")), "bin/vp");
const ignored = new Set(ignoredDirectories);

function diagnosticCode(rule: string) {
  const slash = rule.indexOf("/");
  return slash === -1 ? `eslint(${rule})` : `${rule.slice(0, slash)}(${rule.slice(slash + 1)})`;
}

function lintableFilesFor(glob: string) {
  return globSync(glob, { cwd: repoRoot, exclude: ignoredDirectories }).filter(
    (path) =>
      statSync(join(repoRoot, path), { throwIfNoEntry: false })?.isFile() &&
      lintableExtensions.has(extname(path).toLowerCase()),
  );
}

const exceptionChecks = oxlintExceptions().flatMap(({ files, rules }) =>
  files.flatMap((glob) => {
    const matched = lintableFilesFor(glob);
    return rules.map((rule) => ({ glob, rule, code: diagnosticCode(rule), matched }));
  }),
);
const checkedFiles = [...new Set(exceptionChecks.flatMap(({ matched }) => matched))];

function mirrorWorkspace(sandbox: string) {
  for (const entry of readdirSync(repoRoot, { withFileTypes: true })) {
    if (ignored.has(entry.name) && entry.name !== "node_modules") continue;
    symlinkSync(
      join(repoRoot, entry.name),
      join(sandbox, entry.name),
      entry.isDirectory() ? "dir" : "file",
    );
  }
}

const sandboxes = withSandbox();
let sandboxRoot = "";
let diagnostics: ReturnType<typeof diagnosticsByFile> = new Map();

// why: One type-aware lint run checks every excepted file, and startup can exceed the default
// hook timeout while CI builds in parallel.
beforeAll(async () => {
  if (checkedFiles.length === 0) return;
  sandboxRoot = sandboxes.temporary("rodeo-lint-exceptions-");
  mirrorWorkspace(sandboxRoot);
  const withoutExceptions = {
    ...lintConfig,
    overrides: lintConfig.overrides.slice(0, lintConfig.overrides.length - lintExceptions().length),
  };
  writeFileSync(join(sandboxRoot, ".oxlintrc.json"), JSON.stringify(withoutExceptions));
  const output = await runJson(
    vp,
    ["lint", "-c", ".oxlintrc.json", "--no-ignore", "--format", "json", ...checkedFiles],
    sandboxRoot,
  );
  diagnostics = diagnosticsByFile(output, sandboxRoot);
}, 60_000);

function unusedExceptions() {
  return exceptionChecks
    .filter(
      ({ code, matched }) =>
        !matched.some((file) =>
          (diagnostics.get(resolve(sandboxRoot, file)) ?? []).some((hit) => hit.code === code),
        ),
    )
    .map(({ glob, rule }) => `${rule} on ${glob}`);
}

describe("Lint exceptions", () => {
  it("each suppress a live diagnostic instead of lingering after the code changes", () => {
    expect(
      unusedExceptions(),
      "Delete or narrow each unused exception listed here in lint/exceptions.ts; the matched files no longer trigger that rule.",
    ).toEqual([]);
  });
});
