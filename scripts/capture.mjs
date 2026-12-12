import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { setTimeout as delay } from "node:timers/promises";

import { parseCapture, usage, usageError } from "#tooling/capture-cli";
import {
  argumentSeparator,
  daemonLog,
  daemonScript,
  root,
  socketFile,
  starterFile,
  startLock,
  stateDirectory,
} from "#tooling/capture-endpoint";

const startTimeout = 60_000;
const lockGrace = 2000;
const pollInterval = 25;
const logTail = 15;

function socketPath() {
  try {
    return readFileSync(socketFile, "utf8").trim() || undefined;
  } catch {
    return undefined;
  }
}

function send(socket, body) {
  return new Promise((resolve, reject) => {
    const call = request({ socketPath: socket, path: "/", method: "POST" }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () =>
        resolve({ status: response.statusCode, text: Buffer.concat(chunks).toString("utf8") }),
      );
    });
    call.on("error", reject);
    call.end(body);
  });
}

async function reach(args) {
  const socket = socketPath();
  if (socket === undefined) return undefined;
  try {
    return await send(socket, args.join(argumentSeparator));
  } catch {
    return undefined;
  }
}

function starterRuns() {
  try {
    process.kill(Number(readFileSync(starterFile, "utf8")), 0);
    return true;
  } catch {
    return false;
  }
}

function startInProgress() {
  const lock = statSync(startLock, { throwIfNoEntry: false });
  if (lock === undefined) return false;
  return Date.now() - lock.mtimeMs < lockGrace || starterRuns();
}

function claimStart() {
  if (startInProgress()) return false;
  rmSync(startLock, { recursive: true, force: true });
  try {
    mkdirSync(startLock);
    return true;
  } catch {
    return false;
  }
}

function launch(options) {
  const log = openSync(daemonLog, "a");
  const daemon = spawn(process.execPath, [daemonScript, ...options], {
    cwd: root,
    detached: true,
    stdio: ["ignore", log, log],
  });
  daemon.unref();
  writeFileSync(starterFile, String(daemon.pid));
  return daemon;
}

async function ready(daemon, deadline) {
  if ((await reach(["--ping"]))?.status === 200) return true;
  if (daemon?.exitCode != null || Date.now() >= deadline) return false;
  if (daemon === undefined && !startInProgress()) {
    return (await reach(["--ping"]))?.status === 200;
  }
  await delay(pollInterval);
  return ready(daemon, deadline);
}

function logEnding() {
  try {
    return readFileSync(daemonLog, "utf8").trimEnd().split("\n").slice(-logTail).join("\n");
  } catch {
    return "";
  }
}

async function started(daemon) {
  try {
    return await ready(daemon, Date.now() + startTimeout);
  } finally {
    if (daemon !== undefined) rmSync(startLock, { recursive: true, force: true });
  }
}

async function start(options, tries = 2) {
  mkdirSync(stateDirectory, { recursive: true });
  const daemon = claimStart() ? launch(options) : undefined;
  if (await started(daemon)) return;
  if (daemon === undefined && tries > 1) {
    await start(options, tries - 1);
    return;
  }
  throw new Error(
    `The capture daemon did not start. If Chromium is missing, run npm run test:e2e:install. The end of ${daemonLog}:\n${logEnding()}`,
  );
}

async function warmed() {
  if ((await reach(["--ping"]))?.status === 200) return { status: 200, text: "ready\n" };
  mkdirSync(stateDirectory, { recursive: true });
  if (claimStart()) launch(["--dev", "--warm"]);
  return { status: 200, text: "starting\n" };
}

async function reply(args, { command, request: capture }) {
  if (command === "warm") return warmed();
  const first = await reach(args);
  if (first !== undefined) return first;
  if (command === "stop") return { status: 200, text: "not running\n" };
  await start(capture?.origin === undefined ? ["--dev"] : []);
  const second = await reach(args);
  if (second === undefined) throw new Error("The capture daemon started but did not answer.");
  return second;
}

async function main(args) {
  const parsed = parseCapture(args);
  if (parsed.command === "help") return { status: 200, text: `${usage}\n` };
  if (parsed.error !== undefined)
    return { status: 400, text: `${usageError(parsed.error, args.includes("--json"))}\n` };
  try {
    return await reply(args, parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const body = parsed.request?.json ? JSON.stringify({ ok: false, error: message }) : message;
    return { status: 500, text: body + "\n" };
  }
}

const { status, text } = await main(process.argv.slice(2));
process.stdout.write(text);
process.exitCode = status === 200 ? 0 : 1;
