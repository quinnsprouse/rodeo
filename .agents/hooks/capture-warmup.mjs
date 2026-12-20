import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { daemonRunsOrStarts } from "#tooling/capture-endpoint";

const client = join("scripts", "capture.mjs");
const appSource = "src/";

function inBackground(command, args, cwd, env) {
  spawn(command, args, { cwd, env, detached: true, stdio: "ignore" }).unref();
}

// why: The capture daemon takes about four seconds to start. Starting it after the first edit to
// the app means it is ready by the time the agent captures the change.
export function warmCapture(root, projectPaths, { env = process.env, launch = inBackground } = {}) {
  if (env.CI || !projectPaths.some((path) => path.startsWith(appSource))) return false;
  if (!existsSync(join(root, client)) || daemonRunsOrStarts(root, env)) return false;
  launch(process.execPath, [join(root, client), "--warm"], root, env);
  return true;
}
