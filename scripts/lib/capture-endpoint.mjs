import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { scratchDirectory } from "#tooling/project";

const socketName = "socket";
const ownerName = "daemon.pid";

function stateIn(projectRoot, env) {
  return env.CAPTURE_STATE ?? join(projectRoot, scratchDirectory, "capture");
}

export const root = fileURLToPath(new URL("../..", import.meta.url));
export const stateDirectory = stateIn(root, process.env);
export const socketFile = join(stateDirectory, socketName);
export const ownerFile = join(stateDirectory, ownerName);
export const daemonLog = join(stateDirectory, "daemon.log");
export const daemonScript = join(root, "scripts/capture-daemon.mjs");

const daemonSources = [
  "scripts/capture-daemon.mjs",
  ...readdirSync(join(root, "scripts/lib"))
    .filter((name) => /^capture-.*\.mjs$/.test(name))
    .map((name) => join("scripts/lib", name)),
  "scripts/lib/server.mjs",
];

export function daemonSourcesVersion() {
  try {
    return Math.max(...daemonSources.map((file) => statSync(join(root, file)).mtimeMs));
  } catch {
    return Number.NaN;
  }
}

export const argumentSeparator = "\0";

export function daemonRunsOrStarts(projectRoot, env) {
  const state = stateIn(projectRoot, env);
  try {
    const pid = Number(readFileSync(join(state, ownerName), "utf8"));
    if (!Number.isSafeInteger(pid) || pid <= 0) return false;
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
