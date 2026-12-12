import { parseArgs } from "node:util";

import { exploration } from "#tooling/exploration";

export const usage = `npm run verify -- <command>

  features [text]                 List runnable behaviors without building
  run [text | file.spec.ts:line]  Check the matching behaviors on the built app
  explore [--seed N] [--steps N]  Replay a sequence on every page + targeted interaction tests
  perf                            Measure first loads and save screenshots
  compare <before> <after>        Show test, image and metric changes between saved runs
  review <run> [more runs...]     Show unresolved failures, oldest run first as input
  evaluate <run> <run> [...]      Shuffle matched runs into review/ and keep effort in key.json

Use --save <name> with run, explore or perf to keep a new .scratch/verify/<name> directory.
Text matches part of a title or filename literally. Copy a file:line from features to run tests at that location.
Exploration defaults to seed 1248 and 12 actions per page, with a maximum of 100.
Saved runs accept --tokens N, --minutes N, --calls N and --interventions N for agent trials.
Keep traces and screenshots local. They can include app data.`;

function runName(name) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name)) {
    throw new Error(
      "Use 1 to 64 letters, digits, hyphens or underscores starting with a letter or digit.",
    );
  }
  return name;
}

function effort(values) {
  const measures = {};
  for (const key of ["tokens", "minutes", "calls", "interventions"]) {
    const raw = values[key];
    if (raw === undefined) continue;
    if (!values.save || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
      throw new Error(`--${key} requires --save and a non-negative integer.`);
    }
    measures[key] = Number(raw);
  }
  return measures;
}

function selection(command, query) {
  if (command === "explore" || command === "perf") return ["--grep", `@${command}\\b`];
  if (!query) return [];
  const location = /^(?:e2e\/)?([\w./$-]+\.spec\.ts):(\d+)(?::\d+)?$/.exec(query);
  if (location) return [`/${RegExp.escape(location[1])}:${location[2]}`];
  return ["--grep", RegExp.escape(query)];
}

export function optionsFor(args) {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      save: { type: "string" },
      seed: { type: "string" },
      steps: { type: "string" },
      minutes: { type: "string" },
      tokens: { type: "string" },
      calls: { type: "string" },
      interventions: { type: "string" },
    },
  });
  const [command, ...inputs] = positionals;
  if (values.help || args.length === 0) return { command: "help" };
  const reading = ["compare", "review", "evaluate"].includes(command);
  if (reading) {
    if (
      Object.keys(values).length ||
      inputs.length < (command === "review" ? 1 : 2) ||
      (command === "compare" && inputs.length !== 2) ||
      new Set(inputs).size !== inputs.length
    ) {
      throw new Error(`Provide distinct saved runs for ${command}. See --help.`);
    }
    return { command, runs: inputs.map(runName) };
  }
  if (!["features", "run", "explore", "perf"].includes(command)) throw new Error(usage);
  if (inputs.length > (["features", "run"].includes(command) ? 1 : 0)) {
    throw new Error(`Unexpected arguments for ${command}. Quote a multi-word filter.`);
  }
  if (command !== "explore" && (values.seed !== undefined || values.steps !== undefined)) {
    throw new Error("Only explore accepts --seed and --steps.");
  }
  if (command === "features" && values.save !== undefined)
    throw new Error("Use --save with run, perf or explore.");
  return {
    command,
    selection: selection(command, inputs[0]),
    save: values.save === undefined ? undefined : runName(values.save),
    effort: effort(values),
    plan: exploration(values.seed, values.steps),
  };
}
