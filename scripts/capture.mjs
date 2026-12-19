import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { setTimeout as delay } from "node:timers/promises";

import { parseCapture, usage, usageError } from "#tooling/capture-cli";
import {
  argumentSeparator,
  daemonLog,
  daemonScript,
  root,
  socketFile,
  stateDirectory,
} from "#tooling/capture-endpoint";

const startTimeout = 60_000;
const pollInterval = 25;
const retryInterval = 250;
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

function launch(options) {
  const log = openSync(daemonLog, "a");
  const daemon = spawn(process.execPath, [daemonScript, ...options], {
    cwd: root,
    detached: true,
    stdio: ["ignore", log, log],
  });
  daemon.unref();
  closeSync(log);
  return daemon;
}

function logEnding() {
  try {
    return readFileSync(daemonLog, "utf8").trimEnd().split("\n").slice(-logTail).join("\n");
  } catch {
    return "";
  }
}

async function ready(daemon, options, deadline, retryAt = Date.now() + retryInterval) {
  await delay(pollInterval);
  if ((await reach(["--ping"]))?.status === 200) return true;
  if (Date.now() >= deadline || daemon.signalCode !== null) return false;
  if (daemon.exitCode !== null && daemon.exitCode !== 0) return false;
  if (daemon.exitCode === 0 && Date.now() >= retryAt) {
    return ready(launch(options), options, deadline);
  }
  return ready(daemon, options, deadline, retryAt);
}

async function start(options) {
  mkdirSync(stateDirectory, { recursive: true });
  if (await ready(launch(options), options, Date.now() + startTimeout)) return;
  throw new Error(
    `The capture daemon did not start. If Chromium is missing, run npm run test:e2e:install. The end of ${daemonLog}:\n${logEnding()}`,
  );
}

async function reply(args, { command, request: capture }) {
  const first = await reach(args);
  if (first !== undefined) return first;
  if (command === "stop") return { status: 200, text: "not running\n" };
  if (command === "warm") {
    await start(["--dev", "--warm"]);
    return { status: 200, text: "starting\n" };
  }
  await start(capture && capture.origin === undefined ? ["--dev"] : []);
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
