import { globSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";
import * as z from "zod/mini";

import { ignoredDirectories } from "#tooling/project";

import { declinedLandminesRules, lintConfig } from "./config";
import { declinedDesignSystemRules } from "./design-system";
import { exceptions } from "./exceptions";
import { rodeoRules } from "./rodeo-rules";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const requireFromRoot = createRequire(join(repoRoot, "package.json"));

const cheapPackages = [/^node:/, /^vite-plus$/, /^vite-plus\/lint\/plugins$/];
const staticImport =
  /^(?:import\s+(?!type\s)(?:[^;]*?\sfrom\s+)?|export\s+(?!type\s)[^;]*?\sfrom\s+)["']([^"']+)["']/gm;
const localExtensions = ["", ".ts", ".js", ".mjs"];

function resolveLocal(specifier: string, importer: string) {
  if (specifier.startsWith("#")) return requireFromRoot.resolve(specifier);
  if (!specifier.startsWith("./")) return null;
  const base = join(dirname(importer), specifier);
  return localExtensions
    .map((extension) => base + extension)
    .find((path) => statSync(path, { throwIfNoEntry: false })?.isFile());
}

function packagesLoadedWith(entry: string) {
  const seen = new Set<string>();
  const packages: string[] = [];
  const pending = [entry];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, specifier = ""] of readFileSync(file, "utf8").matchAll(staticImport)) {
      const local = resolveLocal(specifier, file);
      if (local) pending.push(local);
      else if (!cheapPackages.some((cheap) => cheap.test(specifier))) {
        packages.push(`${relative(repoRoot, file)} imports ${specifier}`);
      }
    }
  }
  return packages;
}

describe("vite.config.ts", () => {
  it("loads Vite plugins inside lazyPlugins, not with a static import", () => {
    expect(
      packagesLoadedWith(join(repoRoot, "vite.config.ts")),
      "Load each module listed here with import() inside the lazyPlugins callback. vp lint and vp fmt load vite.config.ts and every local module it imports on every run, including after each agent edit, and a static plugin import adds over a second to each. See docs/agents/VITE_PLUS.md",
    ).toEqual([]);
  });
});

describe("Server code", () => {
  it("stays out of the client bundle through the two settings that keep it there", () => {
    const appTsconfig = readFileSync(join(repoRoot, "tsconfig.app.json"), "utf8");
    const viteConfig = readFileSync(join(repoRoot, "vite.config.ts"), "utf8");

    expect(
      {
        verbatimModuleSyntaxIsOff: /"verbatimModuleSyntax":\s*false/.test(appTsconfig),
        importProtectionIsAnError: /importProtection:\s*\{\s*behavior:\s*"error"/.test(viteConfig),
      },
      'Keep "verbatimModuleSyntax": false in tsconfig.app.json and importProtection: { behavior: "error" } on tanstackStart in vite.config.ts. Without the first, a type-only import keeps a server module in the client bundle. Without the second, the build ships it instead of failing.',
    ).toEqual({ verbatimModuleSyntaxIsOff: true, importProtectionIsAnError: true });
  });
});

describe("UI SDK", () => {
  it("installs its React and core packages at one exact version", () => {
    const { dependencies } = z
      .object({ dependencies: z.record(z.string(), z.string()) })
      .parse(JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")));
    const [react = "", core = ""] = ["@ui-sdk/react", "@ui-sdk/core"].map(
      (name) => dependencies[name],
    );

    expect(
      { exact: /^\d/.test(react), same: react === core },
      "Pin @ui-sdk/react and @ui-sdk/core to the same exact version in package.json. They are a beta that ships together, so a range or a mismatch installs parts that do not fit.",
    ).toEqual({ exact: true, same: true });
  });
});

describe("Custom lint rules", () => {
  it("each have a test of their own", () => {
    expect(
      Object.keys(rodeoRules)
        .map((rule) => `lint/${rule.slice(rule.indexOf("/") + 1)}.test.ts`)
        .filter((test) => !statSync(join(repoRoot, test), { throwIfNoEntry: false })?.isFile()),
      "Write each test listed here with ruleProbes from lint/harness.ts: one probe the rule reports and one it allows.",
    ).toEqual([]);
  });
});

describe("Lint exceptions", () => {
  it("name only files that exist", () => {
    const stale = exceptions
      .flatMap(({ files }) => files)
      .filter(
        (glob) => globSync(glob, { cwd: repoRoot, exclude: ignoredDirectories }).length === 0,
      );

    expect(
      stale,
      "Update or delete each exception in lint/exceptions.ts whose files moved.",
    ).toEqual([]);
  });
});

function reportsAnError(setting: unknown) {
  return (Array.isArray(setting) ? setting[0] : setting) === "error";
}

function undecided(shipped: string[], declined: Record<string, string>) {
  const rules: Record<string, unknown> = lintConfig.rules;
  return shipped.filter(
    (rule) => !reportsAnError(rules[rule]) && (declined[rule] ?? "").trim() === "",
  );
}

describe("The outtrue design-system rules", () => {
  it("are each turned on in lint/design-system.ts or declined there with a reason", () => {
    const every = z
      .object({ rules: z.record(z.string(), z.unknown()) })
      .parse(JSON.parse(readFileSync(requireFromRoot.resolve("outtrue/configs/all.json"), "utf8")));
    expect(
      undecided(Object.keys(every.rules), declinedDesignSystemRules),
      "This version of outtrue ships rules that lint/design-system.ts has not decided on. Turn each one on in designSystemRules there with a rejected sample in lint/policy/design-system.ts, or add it to declinedDesignSystemRules with the reason it does not fit the starter.",
    ).toEqual([]);
  });
});

describe("The landmines rules", () => {
  it("are each turned on in lint/config.ts or declined there with a reason", () => {
    const recommended = z
      .object({ rules: z.record(z.string(), z.unknown()) })
      .parse(
        JSON.parse(
          readFileSync(
            requireFromRoot.resolve("@interfere/landmines/configs/recommended.json"),
            "utf8",
          ),
        ),
      );
    expect(
      undecided(Object.keys(recommended.rules), declinedLandminesRules),
      "This version of @interfere/landmines recommends rules that lint/config.ts has not decided on. Turn each one on in the rules of lint/config.ts with a rejected sample in lint/policy/, or add it to declinedLandminesRules with the reason it does not fit the starter.",
    ).toEqual([]);
  });
});
