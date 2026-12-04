import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { repoRoot } from "./harness";

const appDirectory = join(repoRoot, "src");
const exampleFile = ".env.example";
const readsTheEnvironment = /\bprocess\.env\b|\bimport\.meta\.env\b/;
const quotedText = /`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
const variableName = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+(?=\s*:)/g;

const example = readFileSync(join(repoRoot, exampleFile), "utf8");
const listed = new Set([...example.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]));

const declared = readdirSync(appDirectory, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file))
  .flatMap((file) => {
    const source = readFileSync(join(appDirectory, file), "utf8").replaceAll(quotedText, '""');
    if (!readsTheEnvironment.test(source)) return [];
    return [...new Set(source.match(variableName))].map((name) => ({ name, file: `src/${file}` }));
  });

describe("Environment variables", () => {
  it("are each listed in .env.example when a schema in src declares them", () => {
    expect(
      declared.filter(({ name }) => !listed.has(name)),
      `Add each variable listed here to ${exampleFile} as NAME= under a comment that says what it is for. A variable the example leaves out is one the next deploy forgets to set.`,
    ).toEqual([]);
  });
});
