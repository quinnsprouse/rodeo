import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { isGeneratedPath } from "#tooling/project";
import { spacingNamesShadowingContainers, themeUtilities } from "#tooling/theme-classes";

import { repoRoot } from "./harness";
import { slowHasShape } from "./has-selectors";
import { layoutProperty } from "./rules/no-layout-transition-classes.js";
import { appCss, compiledDeclarations, compiledSelectors, tailwindTheme } from "./theme-css";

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

const stylesheets = filesUnder(appDirectory, [".css"]).map((file) => ({
  file: relative(repoRoot, file),
  css: readFileSync(file, "utf8"),
}));

const declared = stylesheets.flatMap(({ file, css }) =>
  declaredNames(css).map((name) => ({ name, file })),
);

const lintAdvice = themeUtilities.join(" ");

const named = (name: string, text: string) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(text);
const unused = declared.filter(({ name }) => !named(name, source) && !named(name, lintAdvice));

describe("Stylesheets", () => {
  it("declare only utilities and classes that a source file uses or a lint message tells agents to use", () => {
    expect(unused, "Delete each unused rule from its stylesheet, or use it.").toEqual([]);
  });
});

const hasFixes = {
  broad:
    "ends in an element with no class or attribute, so Chrome restyles everything under the :has() on each DOM change. End it in a class, as [:where(.group):has(a)_&]: does, or put :has() on the element it styles.",
  root: "hangs :has() on the document, so every DOM change makes Chrome check the whole page. Set a data attribute on <html> in the event handler that changes the state, and style from that.",
};

function topLevelRules(css: string) {
  const rules: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < css.length; index += 1) {
    const character = css.charAt(index);
    if (character === "{") depth += 1;
    if (character !== "}") continue;
    depth -= 1;
    if (depth === 0) {
      rules.push(css.slice(start, index + 1));
      start = index + 1;
    }
  }
  return rules;
}

function slowHasSelectors(selectors: readonly string[]) {
  return selectors.flatMap((selector) => {
    const shape = slowHasShape(selector);
    return shape === null ? [] : [`${selector} ${hasFixes[shape]}`];
  });
}

const statedReason = /\/\*\s*why:(?:\s+\S+){6,}\s*\*\//;

function layoutTransitions(rule: string) {
  if (statedReason.test(rule)) return [];
  const name =
    /([^{};]+)\{/.exec(rule.replaceAll(/\/\*[\s\S]*?\*\//g, ""))?.[1]?.trim() ?? "A rule";
  return [...rule.matchAll(/transition(?:-property)?\s*:([^;}]+)/g)]
    .flatMap(([, value = ""]) => value.split(","))
    .map((part) => part.trim().split(/\s+/)[0] ?? "")
    .filter((property) => layoutProperty.test(property))
    .map((property) => `${name} transitions ${property}`);
}

describe("Selectors and transitions", () => {
  it("compile to no :has() selector that makes Chrome restyle a whole subtree", async () => {
    const candidates = [...new Set(source.split(/[\s"'`]+/))];
    const selectors = await compiledSelectors(candidates);
    expect(slowHasSelectors(selectors)).toEqual([]);
  });

  it("transition no layout property in a stylesheet without a stated reason", () => {
    expect(
      stylesheets.flatMap(({ file, css }) =>
        topLevelRules(css).flatMap((rule) =>
          layoutTransitions(rule).map((found) => `${file}: ${found}`),
        ),
      ),
      "A transition of a layout property lays out the page again on every frame. Animate translate, scale, or opacity instead. If the element has to change size, say why in a comment inside the rule, of at least six words: /* why: ... */",
    ).toEqual([]);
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
