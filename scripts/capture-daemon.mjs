import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { parseCapture, usage, usageError } from "#tooling/capture-cli";
import { loggedAs } from "#tooling/capture-clock";
import {
  argumentSeparator,
  daemonLog,
  daemonSourcesVersion,
  root,
  ownerFile,
  socketFile,
  stateDirectory,
} from "#tooling/capture-endpoint";
import { report, succeeded } from "#tooling/capture-report";
import { startDevServer } from "#tooling/server";

const idleTimeout = 20 * 60_000;
const lastWords = 500;
const socket =
  process.platform === "win32"
    ? String.raw`\\.\pipe\rodeo-capture-${process.pid}`
    : join(tmpdir(), `rodeo-capture-${process.pid}.sock`);
const version = daemonSourcesVersion();

mkdirSync(stateDirectory, { recursive: true });

const lock = new DatabaseSync(join(stateDirectory, "daemon.sqlite"));
const sqliteBusy = 5;
try {
  lock.exec("BEGIN IMMEDIATE");
} catch (error) {
  if (error.errcode === sqliteBusy) process.exit(0);
  throw error;
}
writeFileSync(ownerFile, String(process.pid));

let dev;

async function forgetOnceExited(running) {
  await running.exited;
  dev = undefined;
}

async function startDev() {
  try {
    const running = await startDevServer({ root, logFile: daemonLog });
    void forgetOnceExited(running);
    return running;
  } catch (error) {
    dev = undefined;
    throw error;
  }
}

function devServer() {
  dev ??= startDev();
  return dev;
}

// why: The dev server takes longer to start than the browser, so it starts first, before this
// process has even loaded Playwright.
if (process.argv.includes("--dev")) void devServer().catch(loggedAs("Starting the dev server"));

async function launch() {
  const [{ chromium }, { createCapturer }] = await Promise.all([
    import("@playwright/test"),
    import("#tooling/capture-page"),
  ]);
  const browser = await chromium.launch();
  const capturer = createCapturer({ browser, outputDirectory: stateDirectory });
  await capturer.openTab();
  return { browser, capturer };
}

const launched = launch();

let stopping = false;

async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearTimeout(idle);
  rmSync(socketFile, { force: true });
  server.close();
  const running = await launched.catch(() => undefined);
  await running?.browser.close().catch(() => undefined);
  const serving = await dev?.catch(() => undefined);
  await serving?.stop();
  rmSync(ownerFile, { force: true });
  rmSync(socket, { force: true });
  lock.close();
}

async function captured(options) {
  const started = performance.now();
  try {
    const history =
      options.save || options.again || options.test
        ? await import("#tooling/capture-history")
        : undefined;
    const session = history?.prepare(options);
    const request = session?.request ?? options;
    const origin = request.origin ?? (await devServer()).origin;
    const { capturer } = await launched;
    const variants = await capturer.capture(request, origin);
    const details = history ? await history.complete(session, variants) : {};
    return {
      status: succeeded(variants) ? 200 : 422,
      text: report(variants, performance.now() - started, request.json, details),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      status: 500,
      text: options.json ? JSON.stringify({ ok: false, error: message }) : message,
    };
  }
}

async function outcome({ command, error, request }, json) {
  if (command === "help") return { status: 200, text: usage };
  if (command === "stop") {
    await shutdown();
    return { status: 200, text: "stopped" };
  }
  if (command === "ping" || command === "warm") return { status: 200, text: "ready" };
  if (error !== undefined) return { status: 400, text: usageError(error, json) };
  return captured(request);
}

const idle = setTimeout(() => void shutdown(), idleTimeout);

async function respond(body, request, response) {
  if (stopping || daemonSourcesVersion() !== version) {
    request.socket.destroy();
    await shutdown();
    return;
  }
  idle.refresh();
  const args = body.split(argumentSeparator).filter((argument) => argument !== "");
  const parsed = parseCapture(args);
  const { status, text } = await outcome(parsed, args.includes("--json"));
  response.writeHead(status, { "content-type": "text/plain; charset=utf-8" }).end(`${text}\n`);
}

const server = createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => void respond(Buffer.concat(chunks).toString("utf8"), request, response));
});

async function preloadHome() {
  const [{ capturer }, { origin }] = await Promise.all([launched, devServer()]);
  await capturer.preload(`${origin}/`);
}

// why: A daemon whose browser failed to start would answer every capture with the same error
// until it idled out. It stops instead, once a waiting capture has had time to read the error.
async function stopWithoutBrowser() {
  try {
    const { browser } = await launched;
    browser.on("disconnected", () => void shutdown());
  } catch {
    setTimeout(() => void shutdown(), lastWords);
  }
}

process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());

rmSync(socket, { force: true });
server.listen(socket, () => {
  writeFileSync(socketFile, `${socket}\n`);
  void stopWithoutBrowser();
  if (process.argv.includes("--warm"))
    void preloadHome().catch(loggedAs("Loading the home page ahead of the first capture"));
});
