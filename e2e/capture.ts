import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { baseURL } from "./environment";
import { test } from "./fixtures";

const capture = fileURLToPath(new URL("../scripts/capture", import.meta.url));
const run = promisify(execFile);

export function useCapture() {
  let state = "";
  async function captureWith(...args: string[]) {
    try {
      return await run(capture, [...args, "--origin", baseURL], {
        env: { ...process.env, CAPTURE_STATE: state },
      });
    } catch (error) {
      if (error instanceof Error && "stdout" in error && typeof error.stdout === "string") {
        error.message += error.stdout;
      }
      throw error;
    }
  }

  test.beforeAll(() => {
    state = mkdtempSync(join(tmpdir(), "rodeo-capture-"));
  });

  test.afterAll(async () => {
    await captureWith("--stop");
    rmSync(state, { recursive: true, force: true });
  });

  return { captureWith, artifact: (...parts: string[]) => join(state, ...parts) };
}
