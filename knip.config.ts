import { existsSync } from "node:fs";

import type { KnipConfig } from "knip";

import { exampleFeatureDirectory } from "#tooling/project";

import { lintConfig } from "./lint/config";

const lintPluginPackages = lintConfig.jsPlugins
  .map(({ specifier }) => specifier)
  .filter((specifier) => !specifier.startsWith("."));

const loadedByPath = [
  "models/*.tla.ts",
  "lint/rules.js",
  "doctor.config.ts",
  "void.config.ts",
  "env.ts",
  "e2e/clean-output.mjs",
  "scripts/capture.mjs",
  "scripts/capture-daemon.mjs",
];

const starterMotionModules = [
  "src/hooks/use-play-on-view.ts",
  "src/components/motion-provider.tsx",
];

const entriesWhileDemoIsInstalled = existsSync(new URL("src/demo", import.meta.url))
  ? ["scripts/remove-demo.mjs", "src/components/starter-home.tsx"]
  : [];

export default {
  entry: [...loadedByPath, ...starterMotionModules, ...entriesWhileDemoIsInstalled],
  ignore: [`${exampleFeatureDirectory}/**`],
  ignoreDependencies: [
    // why: The commit-msg shell hook runs this executable, outside Knip's JavaScript analysis.
    "@commitlint/cli",
    "torph",
    "skullet",
    "glimm",
    // why: Oxlint loads these plugins by package name from lint/config.ts, and Knip reads lint
    // plugins only from vite.config.ts itself.
    ...lintPluginPackages,
  ],
} satisfies KnipConfig;
