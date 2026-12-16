import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";

import { beforeAll, describe, it } from "vite-plus/test";

import { scratchDirectory } from "#tooling/project";
import { tailwindClassesTheThemeReplaced, themeUtilities } from "#tooling/theme-classes";

import { diagnosticsByFile, ignoredByGit, repoRoot, runJson, withSandbox } from "./harness";
import { accessibilityProbes } from "./policy/accessibility";
import { codeShapeProbes } from "./policy/code-shape";
import { correctnessProbes } from "./policy/correctness";
import { designSystemProbes } from "./policy/design-system";
import { interfaceProbes } from "./policy/interface";
import { layerProbes } from "./policy/layers";
import { libraryProbes } from "./policy/libraries";
import { performanceProbes } from "./policy/performance";
import { layerPrefix, standIns, type PolicyTopic, type Probe } from "./policy/probe";
import { reactProbes } from "./policy/react";
import { stylingProbes } from "./policy/styling";
import { testProbes } from "./policy/tests";
import { compiledDeclarations } from "./theme-css";

const require = createRequire(import.meta.url);
const vp = join(dirname(require.resolve("vite-plus/package.json")), "bin/vp");
const sandboxPrefix = "lint-policy-";
const appDeclarations = join(repoRoot, "src", "types", "*.d.ts");

const topics: PolicyTopic[] = [
  correctnessProbes,
  reactProbes,
  stylingProbes,
  designSystemProbes,
  accessibilityProbes,
  interfaceProbes,
  libraryProbes,
  performanceProbes,
  layerProbes,
  codeShapeProbes,
  testProbes,
];
const rejected = topics.flatMap((topic) => topic.rejected);
const allowed = topics.flatMap((topic) => topic.allowed ?? []);

// why: Path-scoped overrides match from the repository root, so a probe for src/lib must sit in
// src/lib. TypeScript's include globs skip its dot directory, and .gitignore lists it.
function probeHome({ layer }: Pick<Probe, "layer">) {
  return layer === undefined
    ? { parent: join(repoRoot, scratchDirectory), prefix: sandboxPrefix }
    : { parent: join(repoRoot, layer), prefix: layerPrefix };
}

function probeDirectory(probe: Pick<Probe, "layer">) {
  const { parent, prefix } = probeHome(probe);
  return join(parent, `${prefix}${process.pid}`);
}

function probePath(probe: Probe) {
  return join(
    probeDirectory(probe),
    probe.file ?? `${probe.name.replaceAll(/[^a-z0-9]+/gi, "-")}.tsx`,
  );
}

const allowedFiles = [
  {
    name: "the e2e fixtures module extending the base test from @playwright/test",
    path: join(repoRoot, "e2e", "fixtures.ts"),
  },
  {
    name: "the Icon component drawing HugeiconsIcon",
    path: join(repoRoot, "src", "components", "icon.tsx"),
  },
];

const probes = [...rejected, ...allowed];
const written = [...probes, ...standIns];
const probeDirectories = [...new Set(written.map((probe) => probeDirectory(probe)))];

function isRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

function leftoverRun(name: string, prefix: string) {
  const pid = name.slice(prefix.length);
  return name.startsWith(prefix) && /^\d+$/.test(pid) && !isRunning(Number(pid));
}

function leftoverProbeDirectories() {
  const homes = new Map(
    written.map((probe) => {
      const { parent, prefix } = probeHome(probe);
      return [parent, prefix] as const;
    }),
  );
  return [...homes].flatMap(([parent, prefix]) =>
    (existsSync(parent) ? readdirSync(parent) : [])
      .filter((name) => leftoverRun(name, prefix))
      .map((name) => join(parent, name)),
  );
}

let diagnostics: ReturnType<typeof diagnosticsByFile> = new Map();

function codesFor(path: string) {
  return (diagnostics.get(path) ?? []).map(({ code }) => code);
}

function reportsFor(path: string) {
  return (diagnostics.get(path) ?? []).map(({ code, message }) => `${code}: ${message}`);
}

function reported(path: string) {
  const reports = reportsFor(path);
  return reports.length === 0 ? "Lint reported nothing." : `Lint reported:\n${reports.join("\n")}`;
}

function helpFor(path: string) {
  return (diagnostics.get(path) ?? []).flatMap(({ help }) => (help === undefined ? [] : [help]));
}

const explained = rejected.flatMap(({ help, ...probe }) =>
  help === undefined ? [] : [{ ...probe, help }],
);

const sandboxes = withSandbox();

// why: One type-aware lint run over every probe takes several seconds, longer than the default
// hook timeout while CI builds in parallel.
beforeAll(async () => {
  for (const directory of leftoverProbeDirectories())
    rmSync(directory, { recursive: true, force: true });
  for (const directory of probeDirectories) {
    sandboxes.directory(directory);
    writeFileSync(
      join(directory, "tsconfig.json"),
      JSON.stringify({
        extends: join(repoRoot, "tsconfig.app.json"),
        include: ["*.ts", "*.tsx", appDeclarations],
      }),
    );
  }
  for (const probe of written) {
    writeFileSync(probePath(probe), probe.source);
    for (const [file, source] of Object.entries(probe.extraFiles ?? {})) {
      writeFileSync(join(probeDirectory(probe), file), source);
    }
  }
  const output = await runJson(
    vp,
    [
      "lint",
      "--no-ignore",
      "--format",
      "json",
      ...probes.map((probe) => probePath(probe)),
      ...allowedFiles.map(({ path }) => path),
    ],
    repoRoot,
  );
  diagnostics = diagnosticsByFile(output, repoRoot);
}, 60_000);

describe("Lint policy", () => {
  it.for(rejected)("rejects $name", (probe, { expect }) => {
    expect(codesFor(probePath(probe)), reported(probePath(probe))).toEqual(
      expect.arrayContaining([expect.stringContaining(probe.rule)]),
    );
  });

  it.for(explained)("gives the project's reason when it rejects $name", (probe, { expect }) => {
    expect(helpFor(probePath(probe))).toEqual([probe.help]);
  });

  it.for(allowed)("allows $name", (probe, { expect }) => {
    expect(reportsFor(probePath(probe))).toEqual([]);
  });

  it.for(allowedFiles)("allows the repository file $name", ({ path }, { expect }) => {
    expect(reportsFor(path)).toEqual([]);
  });

  it("borrows only theme classes that src/styles/app.css defines", async ({ expect }) => {
    const defined = await compiledDeclarations(themeUtilities);
    expect(
      themeUtilities.filter((utility) => !defined.has(utility)),
      "The theme no longer defines these classes. Name its own in scripts/lib/theme-classes.mjs, which the probes, the lint messages, and the lint hints read.",
    ).toEqual([]);
  });

  it("lists as replaced only Tailwind classes the theme leaves undefined", async ({ expect }) => {
    const replaced = Object.keys(tailwindClassesTheThemeReplaced);
    const defined = await compiledDeclarations(replaced);
    expect(
      replaced.filter((utility) => defined.has(utility)),
      "The theme defines these classes, so lint accepts them. Remove them from tailwindClassesTheThemeReplaced in scripts/lib/theme-classes.mjs.",
    ).toEqual([]);
  });

  it("writes its probes only where Git ignores them", async ({ expect }) => {
    const paths = written.map((probe) => relative(repoRoot, probePath(probe)));
    expect(await ignoredByGit(paths)).toEqual(paths);
  });
});
