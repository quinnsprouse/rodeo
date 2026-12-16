import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { repoRoot } from "./harness";

const appDirectory = join(repoRoot, "src");
const schemaFile = "env.ts";
const readsTheEnvironment = /\bprocess\.env\b|\bimport\.meta\.env\b/;
const quotedText = /`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
const variableName = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+(?=\s*:)/g;

const schema = readFileSync(join(repoRoot, schemaFile), "utf8");
const publicSchema = readFileSync(join(appDirectory, "config/public-env.ts"), "utf8");
const publicKeys = publicSchema.match(variableName) ?? [];
const listed = new Set([...publicKeys, ...(schema.match(variableName) ?? [])]);

const declared = readdirSync(appDirectory, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file))
  .flatMap((file) => {
    const source = readFileSync(join(appDirectory, file), "utf8").replaceAll(quotedText, '""');
    if (!readsTheEnvironment.test(source)) return [];
    return [...new Set(source.match(variableName))].map((name) => ({ name, file: `src/${file}` }));
  });

describe("Environment variables", () => {
  it("only exposes public variables through clientEnv", () => {
    expect(publicKeys.filter((key) => !key.startsWith("VITE_"))).toEqual([]);
  });

  it("declares each app environment variable in the Void schema", () => {
    expect(
      declared.filter(({ name }) => !listed.has(name)),
      `Declare server variables in ${schemaFile} and VITE_* keys in src/config/public-env.ts so Void validates them.`,
    ).toEqual([]);
  });
});
