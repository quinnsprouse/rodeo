import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { parseCapture, succeeded } from "#tooling/capture-cli";
import { compare, differences, digest, evidence } from "#tooling/capture-diff";
import { stateDirectory } from "#tooling/capture-endpoint";
import { testFile, writeTest } from "#tooling/capture-test";

function recipe(request) {
  return [
    request.route,
    "--viewport",
    request.viewports.map((v) => v.name).join(","),
    "--scheme",
    request.schemes.length === 2 ? "both" : request.schemes[0],
    "--dpr",
    String(request.dpr),
    ...(request.fullPage ? ["--full"] : []),
    ...(request.motion ? ["--motion"] : []),
    ...(request.of ? ["--of", request.of] : []),
    ...request.steps.flatMap(({ action, target }) => ["--" + action, target]),
  ];
}

function replay(options, baseline) {
  if (!existsSync(baseline)) throw new Error("No saved capture named " + options.again + ".");
  const history = JSON.parse(readFileSync(baseline, "utf8"));
  const { args, external, variants } = history;
  if (
    !Array.isArray(args) ||
    !args.every((arg) => typeof arg === "string") ||
    !Array.isArray(variants)
  )
    throw new Error("Invalid baseline.");
  const { request } = parseCapture([...args, "--save", options.again]);
  if (!request || JSON.stringify(recipe(request)) !== JSON.stringify(args))
    throw new Error("Invalid capture recipe.");
  if (external && !options.origin)
    throw new Error("Repeat this capture with an explicit --origin.");
  for (const variant of variants)
    for (const frame of variant.frames) stored(dirname(baseline), frame.hash);
  request.steps.push(...options.steps);
  const { origin, json, test, diagnose, again } = options;
  return { request: { ...request, origin, json, test, diagnose, again }, variants };
}

function stored(folder, hash) {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("Invalid screenshot reference.");
  const file = join(folder, hash + ".png");
  const bytes = readFileSync(file);
  if (digest(bytes) !== hash) throw new Error("Stored screenshot differs from the baseline.");
  return { file, bytes };
}

function freeze(folder, files, { file, shot, tree, focus }) {
  const bytes = readFileSync(file);
  const hash = digest(bytes);
  const path = join(folder, hash + ".png");
  if (!existsSync(path)) writeFileSync(path, bytes, { flag: "wx" });
  else stored(folder, hash);
  files[files.indexOf(file)] = path;
  unlinkSync(file);
  return { shot, hash, ...evidence(tree, focus) };
}

function compareShot(folder, previous, frame) {
  if (!previous || previous.shot !== frame.shot) throw new Error("Missing saved screenshot.");
  const before = stored(folder, previous.hash);
  const after = stored(folder, frame.hash);
  return {
    shot: frame.shot,
    before: before.file,
    after: after.file,
    ...compare(previous, frame, before.bytes, after.bytes),
  };
}

function review(folder, variant, previous) {
  const { label, files, checkpoints } = variant;
  const frames = checkpoints.map((frame) => freeze(folder, files, frame));
  if (previous) {
    const original = previous.find((item) => item.label === label);
    if (!original || original.frames.length !== frames.length)
      throw new Error("Missing saved variant for " + label + ".");
    const comparison = frames.map((frame, index) =>
      compareShot(folder, original.frames[index], frame),
    );
    variant.comparison = comparison;
    const lines = differences(comparison);
    if (lines.length) variant.sections.push({ title: "changes", lines });
  }
  return { label, frames };
}

function saveReview(session, variants) {
  const { baseline, request, previous } = session;
  const folder = dirname(baseline);
  mkdirSync(folder, { recursive: true });
  const records = variants.map((variant) => review(folder, variant, previous));
  if (!previous) {
    const content = { args: recipe(request), external: Boolean(request.origin), variants: records };
    writeFileSync(baseline, JSON.stringify(content, null, 2) + "\n", { flag: "wx" });
    return { saved: request.save, baseline };
  }
  const changed = variants.filter((variant) =>
    variant.comparison.some((frame) => frame.changed),
  ).length;
  return { again: request.save, baseline, changed };
}

export function prepare(options) {
  const name = options.again ?? options.save;
  const baseline = name ? join(stateDirectory, "reviews", name, "baseline.json") : undefined;
  if (options.save && existsSync(baseline))
    throw new Error(name + " already exists. Use --again " + name + " or a new name.");
  const { request, variants } = options.again ? replay(options, baseline) : { request: options };
  if (name) request.name = "capture-" + randomUUID();
  const test = testFile(request);
  return { request, baseline, previous: variants, test };
}

export async function complete(session, variants) {
  if (!succeeded(variants)) return {};
  const { test, request } = session;
  const info = request.save ? saveReview(session, variants) : {};
  if (test) await writeTest(request, test);
  return { ...info, test };
}
