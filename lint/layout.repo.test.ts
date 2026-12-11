import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, matchesGlob, normalize } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import {
  appUnitTestReason,
  docReason,
  generatedGlobs,
  ignoredDirectories,
  isAllowedDoc,
  isAppUnitTest,
  isGeneratedPath,
  isMarkdown,
  scratchDirectory,
} from "#tooling/project";

import { ignoredByGit, repoRoot } from "./harness";

const ignored = new Set(ignoredDirectories);

function filesGitWouldCommit() {
  const listing = spawnSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: repoRoot, encoding: "utf8" },
  );
  return listing.status === 0 ? listing.stdout.split("\0").filter((file) => file !== "") : null;
}

function filesOnDisk(directory = ""): string[] {
  return readdirSync(join(repoRoot, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = directory === "" ? entry.name : `${directory}/${entry.name}`;
    if (!entry.isDirectory()) return [path];
    return ignored.has(entry.name) ? [] : filesOnDisk(path);
  });
}

const files = filesGitWouldCommit() ?? filesOnDisk();

const namesADoc = /(?<![\w./-])(?:docs\/agents|gui)\/[\w./-]+\.md\b/g;
const linksADoc = /\]\((?!https?:)([^)#\s]+\.md)(?:#[^)]*)?\)/g;
const readsAsText = /\.(?:css|js|json|md|mjs|ts|tsx)$/;

function docsNamedIn(file: string) {
  const text = readFileSync(join(repoRoot, file), "utf8");
  const named = text.match(namesADoc) ?? [];
  const linked = isMarkdown(file)
    ? [...text.matchAll(linksADoc)].map(([, link = ""]) => normalize(join(dirname(file), link)))
    : [];
  return [...named, ...linked];
}

const tracked = new Set(files);
const missingDocs = files
  .filter(
    (file) =>
      readsAsText.test(file) && !file.endsWith(".test.ts") && existsSync(join(repoRoot, file)),
  )
  .flatMap((file) => docsNamedIn(file).map((doc) => ({ file, doc })))
  .filter(({ doc }) => !tracked.has(doc));
const misplacedDocs = files.filter((file) => isMarkdown(file) && !isAllowedDoc(file));
const duplicateInstructions = files.filter(
  (file) =>
    file === "CLAUDE.md" &&
    existsSync(join(repoRoot, file)) &&
    realpathSync(join(repoRoot, file)) !== realpathSync(join(repoRoot, "AGENTS.md")) &&
    readFileSync(join(repoRoot, file), "utf8").trim() !== "@AGENTS.md",
);
const appUnitTests = files.filter((file) => isAppUnitTest(file));
const scratchNote = `${scratchDirectory}/plan.md`;

describe("Repository layout", () => {
  it("keeps Markdown where the doc policy allows it", () => {
    expect(misplacedDocs, `Move or delete each file listed here. ${docReason}`).toEqual([]);
  });

  it("keeps Claude instructions in sync with the root", () => {
    expect(tracked.has("AGENTS.md")).toBe(true);
    expect(
      duplicateInstructions,
      "Link CLAUDE.md to AGENTS.md or replace its contents with @AGENTS.md.",
    ).toEqual([]);
  });

  it("names only guides that exist, in every lint message, script, and doc", () => {
    expect(
      missingDocs,
      "Each file listed here points at a guide that is gone. Say what the reader needs in the message itself, or point at a guide that exists.",
    ).toEqual([]);
  });

  it("keeps unit tests out of app code", () => {
    expect(appUnitTests, `Delete each test listed here. ${appUnitTestReason}`).toEqual([]);
  });

  it("keeps the scratch directory, where the doc policy sends notes, out of Git", async () => {
    expect(isAllowedDoc(scratchNote)).toBe(true);
    expect(await ignoredByGit([scratchNote])).toEqual([scratchNote]);
  });

  it("names the same generated files by path and by glob", () => {
    expect(files.filter((file) => isGeneratedPath(file))).toEqual(
      files.filter((file) => generatedGlobs.some((glob) => matchesGlob(file, glob))),
    );
  });
});
