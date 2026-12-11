import { spawn } from "node:child_process";

import { diagnosticReader } from "#tooling/lint-hints";

const TASK_COMMUNICATION_FAILURE = "Failed to set up task communication";
const OUTPUT_TAIL_LIMIT = 8_192;

const taskAndFlags = process.argv.slice(2);

if (!taskAndFlags.some((argument) => !argument.startsWith("-"))) {
  console.error("Usage: node scripts/run-verification.mjs [vp run flags] <verification-task>");
  process.exit(2);
}

// why: TanStack Start loads every environment variable into the build, so Vite Task fingerprints
// them all, and the name of the npm script that started this run would miss the build cache.
const taskEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("npm_lifecycle_")),
);

function lineRewriter(destination, reader) {
  let partial = "";

  function flush() {
    if (partial) destination.write(reader.line(partial));
    partial = "";
  }

  return {
    write(text) {
      const lines = `${partial}${text}`.split("\n");
      partial = lines.pop();
      if (lines.length > 0) destination.write(`${lines.map(reader.line).join("\n")}\n`);
      if (partial.length > OUTPUT_TAIL_LIMIT) flush();
    },
    flush,
  };
}

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("vp", args, {
      env: taskEnv,
      stdio: ["inherit", "pipe", "pipe"],
    });
    const reader = diagnosticReader();
    let outputTail = "";

    function forward(stream, destination) {
      const rewriter = lineRewriter(destination, reader);
      stream.setEncoding("utf8");
      stream.on("data", (chunk) => {
        rewriter.write(chunk);
        outputTail = `${outputTail}${chunk}`.slice(-OUTPUT_TAIL_LIMIT);
      });
      return rewriter;
    }

    const rewriters = [
      forward(child.stdout, process.stdout),
      forward(child.stderr, process.stderr),
    ];
    child.on("error", reject);
    child.on("close", (code, signal) => {
      for (const rewriter of rewriters) rewriter.flush();
      resolve({ code: code ?? 1, signal, outputTail, hints: reader.hints() });
    });
  });
}

let result = await run(["run", ...taskAndFlags]);

if (result.code !== 0 && result.outputTail.includes(TASK_COMMUNICATION_FAILURE)) {
  console.warn("Vite Task communication is unavailable; retrying this profile without cache.");
  result = await run(["run", "--no-cache", ...taskAndFlags]);
}

if (result.hints) process.stdout.write(`\n${result.hints.trimStart()}\n`);

if (result.signal) {
  process.kill(process.pid, result.signal);
} else {
  process.exitCode = result.code;
}
