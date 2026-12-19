import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { useCapture } from "./capture";
import { expect, test } from "./fixtures";

const daemon = fileURLToPath(new URL("../scripts/capture-daemon.mjs", import.meta.url));
const run = promisify(execFile);

test.describe("scripts/capture startup", () => {
  const { captureWith, artifact } = useCapture();

  test("one daemon wins startup and clients recover after it crashes", async () => {
    const state = artifact();
    const env = { ...process.env, CAPTURE_STATE: state, TMPDIR: state };
    const start = () => spawn(process.execPath, [daemon], { env, stdio: "ignore" });
    const candidates = [start(), start()];
    const exits = candidates.map((child) => once(child, "exit"));
    const socket = artifact("socket");

    try {
      await expect.poll(() => candidates.filter((child) => child.exitCode === 0)).toHaveLength(1);
      await expect.poll(() => existsSync(socket)).toBe(true);
      const original = readFileSync(socket, "utf8");
      await run(process.execPath, [daemon], { env, timeout: 5000 });
      expect((await captureWith("--ping")).stdout.trim()).toBe("ready");
      expect(readFileSync(socket, "utf8")).toBe(original);
    } finally {
      for (const child of candidates) child.kill("SIGKILL");
      await Promise.all(exits);
    }

    const stale = readFileSync(socket, "utf8");
    const replies = await Promise.all([captureWith("--ping"), captureWith("--ping")]);
    expect(replies.map(({ stdout }) => stdout.trim())).toEqual(["ready", "ready"]);
    expect(readFileSync(socket, "utf8")).not.toBe(stale);
    expect((await captureWith("--stop")).stdout.trim()).toBe("stopped");
    expect(existsSync(artifact("daemon.pid"))).toBe(false);
  });
});
