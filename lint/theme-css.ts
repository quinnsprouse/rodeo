import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

import { compile } from "tailwindcss";

import { repoRoot } from "./harness";

const appStylesheet = join(repoRoot, "src", "styles", "app.css");
export const appCss = readFileSync(appStylesheet, "utf8");

const requireFromRoot = createRequire(join(repoRoot, "package.json"));

export const tailwindTheme = readFileSync(requireFromRoot.resolve("tailwindcss/theme.css"), "utf8");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function packageStylesheet(name: string) {
  const directory = join(repoRoot, "node_modules", name);
  const manifest: unknown = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
  const exported = isRecord(manifest) && isRecord(manifest.exports) ? manifest.exports["."] : null;
  const style = isRecord(exported) ? exported.style : null;
  if (typeof style !== "string") throw new Error(`${name} exports no stylesheet`);
  return join(directory, style);
}

function loadStylesheet(id: string, base: string) {
  const path = id.startsWith(".") ? resolve(base, id) : packageStylesheet(id);
  return Promise.resolve({ path, base: dirname(path), content: readFileSync(path, "utf8") });
}

export async function compiledDeclarations(utilities: readonly string[]) {
  const compiler = await compile(appCss, { base: dirname(appStylesheet), loadStylesheet });
  const css = compiler.build([...utilities]);
  return new Map(
    [...css.matchAll(/^\s*\.([\w-]+) \{\s*([\w-]+): ([^;]+);/gm)].map(
      ([, utility = "", property = "", value = ""]) => [utility, `${property}: ${value}`],
    ),
  );
}

export async function compiledSelectors(candidates: readonly string[]) {
  const compiler = await compile(appCss, { base: dirname(appStylesheet), loadStylesheet });
  const css = compiler.build([...candidates]);
  return [...css.matchAll(/^\s*([^@{}\s][^{};]*?)\s*\{/gm)].map(([, selector = ""]) => selector);
}
