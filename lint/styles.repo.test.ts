import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { isGeneratedPath } from "#tooling/project";
import { spacingNamesShadowingContainers, themeUtilities } from "#tooling/theme-classes";

import { repoRoot } from "./harness";
import { appCss, compiledDeclarations, tailwindTheme } from "./theme-css";

const appDirectory = join(repoRoot, "src");

function filesUnder(directory: string, extensions: readonly string[]): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((file) => !file.split("/").some((segment) => segment.startsWith(".")))
    .filter((file) => extensions.some((extension) => file.endsWith(extension)))
    .map((file) => join(directory, file));
}

function declaredNames(css: string) {
  const utilities = [...css.matchAll(/@utility\s+([\w-]+)/g)].map((match) => match[1] ?? "");
  const classes = [...css.matchAll(/^\.([\w-]+)[\s,:{]/gm)].map((match) => match[1] ?? "");
  return [...utilities, ...classes];
}

const source = filesUnder(appDirectory, [".ts", ".tsx"])
  .filter((file) => !isGeneratedPath(relative(repoRoot, file)))
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");

const declared = filesUnder(appDirectory, [".css"]).flatMap((file) =>
  declaredNames(readFileSync(file, "utf8")).map((name) => ({
    name,
    file: relative(repoRoot, file),
  })),
);

const lintAdvice = themeUtilities.join(" ");

const named = (name: string, text: string) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(text);
const unused = declared.filter(({ name }) => !named(name, source) && !named(name, lintAdvice));

describe("Stylesheets", () => {
  it("declare only utilities and classes that a source file uses or a lint message tells agents to use", () => {
    expect(unused, "Delete each unused rule from its stylesheet, or use it.").toEqual([]);
  });
});

const themeNames = (css: string, namespace: string) =>
  [...css.matchAll(new RegExp(`--${namespace}-([\\w-]+):`, "g"))].map((match) => match[1] ?? "");

const containerNames = new Set(themeNames(tailwindTheme, "container"));
const shadowedNames = themeNames(appCss, "spacing").filter((name) => containerNames.has(name));

const widthUtilities = [
  { prefix: "w", property: "width" },
  { prefix: "min-w", property: "min-width" },
  { prefix: "max-w", property: "max-width" },
  { prefix: "basis", property: "flex-basis" },
].flatMap(({ prefix, property }) =>
  shadowedNames.map((name) => ({ utility: `${prefix}-${name}`, property, name })),
);

async function compiledRules(utilities: readonly string[]) {
  const declarations = await compiledDeclarations(utilities);
  return utilities.map((utility) => `${utility} { ${declarations.get(utility) ?? "missing"} }`);
}

describe("Theme sizes", () => {
  it("leave Tailwind's container widths on the width utilities whose names the spacing scale shares", async () => {
    expect(
      await compiledRules(widthUtilities.map(({ utility }) => utility)),
      "Map each listed name to its container width in src/styles/app.css, as --max-width-xl: var(--container-xl) does.",
    ).toEqual(
      widthUtilities.map(
        ({ utility, property, name }) => `${utility} { ${property}: var(--container-${name}) }`,
      ),
    );
  });

  it("are the names the lint rule rejects on logical sizes, which have no theme key to map", () => {
    expect(
      shadowedNames,
      "Update spacingNamesShadowingContainers in scripts/lib/theme-classes.mjs.",
    ).toEqual(spacingNamesShadowingContainers);
  });
});
