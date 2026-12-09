import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, it } from "vite-plus/test";

import { warmCapture } from "./capture-warmup.mjs";

let project = "";
const launched: string[][] = [];
const launch = (command: string, args: string[], cwd: string) => {
  launched.push([command, ...args, cwd]);
};
const afterEdit = (paths: string[], env: Record<string, string> = {}) =>
  warmCapture(project, paths, { env, launch });

beforeAll(() => {
  project = realpathSync(mkdtempSync(join(tmpdir(), "rodeo-capture-warmup-")));
  mkdirSync(join(project, "scripts"));
  writeFileSync(join(project, "scripts", "capture.mjs"), "");
});

afterAll(() => {
  rmSync(project, { recursive: true, force: true });
});

describe("capture warm-up after an edit", () => {
  it("leaves the daemon alone after an edit outside the app, and in CI", ({ expect }) => {
    expect(afterEdit(["docs/agents/TESTING.md", "lint/rules.js"])).toBe(false);
    expect(afterEdit(["src/routes/index.tsx"], { CI: "true" })).toBe(false);
    expect(launched).toEqual([]);
  });

  it("starts the daemon after an edit to the app, and not while one is starting", ({ expect }) => {
    expect(afterEdit(["lint/rules.js", "src/routes/index.tsx"])).toBe(true);
    expect(launched).toEqual([
      [process.execPath, join(project, "scripts", "capture.mjs"), "--warm", project],
    ]);

    mkdirSync(join(project, ".scratch", "capture", "starting"), { recursive: true });
    expect(afterEdit(["src/routes/index.tsx"])).toBe(false);
    expect(launched).toHaveLength(1);
  });
});
