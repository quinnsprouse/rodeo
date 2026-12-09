import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { scratchDirectory } from "#tooling/project";

const socketName = "socket";
const startLockName = "starting";

function stateIn(projectRoot) {
  return process.env.CAPTURE_STATE ?? join(projectRoot, scratchDirectory, "capture");
}

export const root = fileURLToPath(new URL("../..", import.meta.url));
export const stateDirectory = stateIn(root);
export const socketFile = join(stateDirectory, socketName);
export const startLock = join(stateDirectory, startLockName);
export const starterFile = join(startLock, "pid");
export const daemonLog = join(stateDirectory, "daemon.log");
export const daemonScript = join(root, "scripts/capture-daemon.mjs");

const daemonSources = [
  "scripts/capture-daemon.mjs",
  "scripts/lib/capture-cli.mjs",
  "scripts/lib/capture-clock.mjs",
  "scripts/lib/capture-endpoint.mjs",
  "scripts/lib/capture-page.mjs",
  "scripts/lib/capture-settle.mjs",
  "scripts/lib/capture-steps.mjs",
  "scripts/lib/capture-watch.mjs",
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

function listens(socketPathFile) {
  try {
    return existsSync(readFileSync(socketPathFile, "utf8").trim());
  } catch {
    return false;
  }
}

export function daemonRunsOrStarts(projectRoot) {
  const state = stateIn(projectRoot);
  return listens(join(state, socketName)) || existsSync(join(state, startLockName));
}
