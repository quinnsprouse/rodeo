import { spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, openSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";
const pollInterval = 200;
const builtStartTimeout = 30_000;
const devPollInterval = 25;
const devStartTimeout = 60_000;
// why: The first render of a page takes about a second, and whoever asked for the dev server is
// about to load a page anyway. Vite serves its own client as soon as it is up.
const viteClient = "/@vite/client";

export function reservePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", reject);
    probe.listen(0, host, () => {
      const { port } = probe.address();
      probe.close(() => resolvePort(port));
    });
  });
}

function spawnLogged({ root, logFile, args, env, ownGroup = false }) {
  const log = logFile === undefined ? undefined : openSync(logFile, "a");
  const server = spawn(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: log === undefined ? "ignore" : ["ignore", log, log],
    detached: ownGroup,
  });
  if (log !== undefined) closeSync(log);
  return server;
}

async function answers(origin) {
  try {
    const response = await fetch(origin);
    await response.body?.cancel();
    return response.status < 500;
  } catch {
    return false;
  }
}

function hasExited(server) {
  return server.exitCode !== null || server.signalCode !== null;
}

async function waitForAnswer(server, origin, deadline, interval) {
  if (await answers(origin)) return true;
  if (hasExited(server) || Date.now() >= deadline) return false;
  await delay(interval);
  return waitForAnswer(server, origin, deadline, interval);
}

function stopper(server) {
  return async () => {
    if (hasExited(server)) return;
    const exit = once(server, "exit");
    server.kill();
    await exit;
  };
}

function signalGroup(pid) {
  try {
    process.kill(-pid);
    return true;
  } catch {
    return false;
  }
}

// why: vp dev runs Vite in a child process and does not pass a signal on to it, so stopping only
// vp leaves the dev server running. The whole process group has to get the signal.
function groupStopper(server) {
  const stopLeader = stopper(server);
  return async () => {
    if (signalGroup(server.pid) && !hasExited(server)) await once(server, "exit");
    await stopLeader();
  };
}

async function started({
  server,
  origin,
  probe = origin,
  timeout,
  interval,
  name,
  stop = stopper(server),
}) {
  if (await waitForAnswer(server, probe, Date.now() + timeout, interval)) return { origin, stop };
  const exitStatus = server.signalCode ?? server.exitCode;
  await stop();
  throw new Error(
    exitStatus === null
      ? `${name} did not answer ${probe} with a status below 500 within ${timeout} ms.`
      : `${name} exited with ${exitStatus} before it answered.`,
  );
}

export async function startBuiltServer({ root, logFile }) {
  const port = await reservePort();
  const server = spawnLogged({
    root,
    logFile,
    args: [vitePlusBinary(root), "preview", "--host", host, "--port", String(port), "--strictPort"],
    ownGroup: true,
    env: { NODE_ENV: "production", HOST: host, PORT: String(port) },
  });
  return started({
    server,
    origin: `http://${host}:${port}`,
    stop: groupStopper(server),
    timeout: builtStartTimeout,
    interval: pollInterval,
    name: `The built server in ${root}`,
  });
}

function vitePlusBinary(root) {
  const vitePlus = createRequire(join(root, "package.json")).resolve("vite-plus/package.json");
  return join(dirname(vitePlus), "bin/vp");
}

export async function startDevServer({ root, logFile }) {
  const port = await reservePort();
  const server = spawnLogged({
    root,
    logFile,
    args: [vitePlusBinary(root), "dev", "--host", host, "--port", String(port), "--strictPort"],
    ownGroup: true,
  });
  const origin = `http://${host}:${port}`;
  const running = await started({
    server,
    stop: groupStopper(server),
    origin,
    probe: origin + viteClient,
    timeout: devStartTimeout,
    interval: devPollInterval,
    name: `The dev server in ${root}`,
  });
  return { ...running, exited: once(server, "exit") };
}
