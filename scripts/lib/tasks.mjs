import { ignoredDirectories, workerOutput } from "#tooling/project";

// why: Vite Task's automatic file tracing needs a shared-memory channel that restricted agent
// sandboxes may not allow, so caching depends on these explicit inputs.
const verificationInputs = [
  "**",
  "!.void-wrangler.jsonc",
  "!.env",
  ...ignoredDirectories.map((directory) => `!${directory}/**`),
];

export const tasks = {
  "verify:hooks": {
    command: "vp test run .agents/hooks/",
    cache: {
      input: [...verificationInputs, "!src/**", "!e2e/**", "!public/**"],
      env: ["VITE_*", "NODE_ENV"],
    },
  },
  "verify:source": {
    command: [
      "node scripts/check-toolchain.mjs",
      "void prepare",
      "node scripts/generate-route-tree.mjs",
      "vp check",
    ],
    cache: {
      input: verificationInputs,
      output: ["src/routeTree.gen.ts"],
      env: ["VITE_*", "NODE_ENV"],
    },
  },
  "verify:fast": {
    command: "vp test run --exclude '.agents/hooks/**'",
    dependsOn: ["verify:source", "verify:hooks"],
    cache: {
      input: verificationInputs,
      env: ["VITE_*", "NODE_ENV"],
    },
  },
  "verify:build": {
    command: ["node e2e/clean-output.mjs", "vp run verify:bundle"],
    dependsOn: ["verify:fast"],
    cache: false,
  },
  "verify:bundle": {
    command: "npm run build:e2e",
    cache: {
      input: verificationInputs,
      output: [`${workerOutput}/**`],
      env: ["VITE_*", "NODE_ENV"],
    },
  },
  "verify:dead-code": {
    command: "knip --reporter compact",
    dependsOn: ["verify:build"],
    cache: {
      input: verificationInputs,
    },
  },
  "verify:push": {
    command: "playwright test",
    dependsOn: ["verify:dead-code"],
    cache: false,
  },
  "verify:template": {
    command: "node scripts/test-template.mjs",
    dependsOn: ["verify:fast"],
    cache: false,
  },
  "verify:doctor": {
    command: "react-doctor",
    cache: false,
  },
  "verify:ci": {
    command: ["vp run verify:doctor", "npm audit --audit-level=high"],
    dependsOn: ["verify:template"],
    cache: false,
  },
};
