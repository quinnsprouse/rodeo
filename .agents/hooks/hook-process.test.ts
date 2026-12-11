import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import * as z from "zod/mini";

import { hermeticGitEnv } from "#tooling/git-env";
import { run } from "#tooling/run";

import { event as guardHookEvent } from "./pre-tool-guard.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const gitEnv = hermeticGitEnv();

type Decision = "allow" | "ask" | "deny";

let fixtures = "";
const project = () => join(fixtures, "project");
const projectLink = () => join(fixtures, "project-link");
const hook = (name: string, root = project()) => join(root, ".agents", "hooks", `${name}.mjs`);

function copyHooks(root: string) {
  for (const path of [join(".agents", "hooks"), "scripts", "package.json"]) {
    cpSync(join(repoRoot, path), join(root, path), {
      recursive: true,
      filter: (source) => !source.endsWith(".test.ts"),
    });
  }
}

function git(...args: string[]) {
  execFileSync("git", ["-c", "user.name=Rodeo Test", "-c", "user.email=test@localhost", ...args], {
    cwd: project(),
    env: gitEnv,
    stdio: "ignore",
  });
}

async function runHook(name: string, input: unknown, root = project()) {
  const { status, stdout } = await run(process.execPath, [hook(name, root)], {
    env: gitEnv,
    input: typeof input === "string" ? input : JSON.stringify(input),
  });
  return {
    status,
    printed: stdout
      .split("\n")
      .slice(0, -1)
      .map((line): unknown => JSON.parse(line)),
  };
}

function guardEvent(toolName: string, toolInput: Record<string, string>) {
  return { hook_event_name: guardHookEvent, tool_name: toolName, tool_input: toolInput };
}

const bash = (command: string) => guardEvent("Bash", { command });

const guardOutput = z.object({
  hookSpecificOutput: z.object({
    hookEventName: z.literal("PreToolUse"),
    permissionDecision: z.enum(["ask", "deny"]),
    permissionDecisionReason: z.string().check(z.minLength(1)),
  }),
});

async function guardDecisions(input: unknown, root = project()) {
  const { status, printed } = await runHook("pre-tool-guard", input, root);
  return {
    status,
    decisions: printed.map((line) => guardOutput.parse(line).hookSpecificOutput.permissionDecision),
  };
}

function printedDecisions(decision: Decision) {
  return { status: 0, decisions: decision === "allow" ? [] : [decision] };
}

function editEvent(filePath: string) {
  return { hook_event_name: "PostToolUse", tool_name: "Edit", tool_input: { file_path: filePath } };
}

const installAdvice: unknown = expect.stringContaining("npm ci");
const stopEvent = { hook_event_name: "Stop", stop_hook_active: false };

beforeAll(() => {
  fixtures = realpathSync(mkdtempSync(join(tmpdir(), "rodeo-hook-process-")));
  mkdirSync(join(project(), "src"), { recursive: true });
  writeFileSync(join(project(), "README.md"), "# Fixture\n");
  git("init", "--quiet", "--initial-branch=main");
  git("add", "README.md");
  git("commit", "--quiet", "-m", "chore: fixture baseline");
  copyHooks(project());
  writeFileSync(join(project(), "src", "probe.ts"), "export const probe = 1;\n");
  writeFileSync(join(fixtures, "outside.ts"), "export const outside = 1;\n");
  symlinkSync(project(), projectLink(), "dir");
});

afterAll(() => {
  rmSync(fixtures, { recursive: true, force: true });
});

describe.concurrent("hooks run as processes from a copy in a fixture", { timeout: 30_000 }, () => {
  it("the pre-tool guard prints each verdict on stdout in the PreToolUse shape", async () => {
    const cases: [unknown, Decision][] = [
      [bash('git commit -m "feat: x" --no-verify'), "deny"],
      [bash("git push --force origin main"), "ask"],
      [bash("npm run check"), "allow"],
    ];
    const runs = await Promise.all(cases.map(([input]) => guardDecisions(input)));
    expect(runs).toEqual(cases.map(([, decision]) => printedDecisions(decision)));
  });

  it("the pre-tool guard launched through a symlink guards paths given through it", async () => {
    const cases: [unknown, Decision][] = [
      [guardEvent("Edit", { file_path: join(projectLink(), "package-lock.json") }), "deny"],
      [{ ...bash("rm -rf src"), cwd: projectLink() }, "ask"],
      [{ ...bash("rm -rf src/missing"), cwd: projectLink() }, "allow"],
    ];
    const runs = await Promise.all(cases.map(([input]) => guardDecisions(input, projectLink())));
    expect(runs).toEqual(cases.map(([, decision]) => printedDecisions(decision)));
  });

  it("the pre-tool guard never blocks on malformed input", async () => {
    expect(await runHook("pre-tool-guard", "not json")).toEqual({ status: 0, printed: [] });
  });

  it("post-edit prints its feedback for project files and stays quiet about other files", async () => {
    const inside = editEvent(join(project(), "src", "probe.ts"));
    const outside = editEvent(join(fixtures, "outside.ts"));
    expect(await runHook("post-edit", inside)).toEqual({
      status: 0,
      printed: [
        {
          hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext: installAdvice,
          },
        },
      ],
    });
    expect(await runHook("post-edit", outside)).toEqual({ status: 0, printed: [] });
  });

  it("the stop check prints its verdict on stdout", async () => {
    expect(await runHook("stop-check", stopEvent)).toMatchObject({
      status: 0,
      printed: [{ decision: "block", reason: installAdvice }],
    });
  });
});
