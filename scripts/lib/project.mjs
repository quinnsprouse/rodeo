import { matchesGlob } from "node:path";

export const fontOutputs = {
  fonts: "src/assets/fonts",
  stylesheet: "src/styles/fonts.gen.css",
  usage: "scripts/fonts/usage.json",
};

export const generatedFiles = [
  {
    path: "src/routeTree.gen.ts",
    generator: "TanStack Router",
    howToRegenerate:
      "Add, edit, or delete a file under src/routes/ and the hooks, `npm run check`, dev, and build regenerate it.",
  },
  {
    path: "src/lib/cn-tables.ts",
    generator: "the cn Vite plugin",
    howToRegenerate:
      "Change the class names in src/ or the theme in src/styles/app.css, and dev and build regenerate it.",
  },
  ...[fontOutputs.stylesheet, `${fontOutputs.fonts}/`, fontOutputs.usage].map((path) => ({
    path,
    generator: "`npm run fonts`",
    howToRegenerate:
      "It reads the pages and scripts/fonts/sources/. Change the content or scripts/fonts/subset.py and rerun it.",
  })),
];

function isDirectoryEntry(generatedPath) {
  return generatedPath.endsWith("/");
}

export function generatedFileAt(path) {
  return generatedFiles.find((file) =>
    isDirectoryEntry(file.path) ? path.startsWith(file.path) : path === file.path,
  );
}

export function isGeneratedPath(path) {
  return generatedFileAt(path) !== undefined;
}

export const generatedGlobs = generatedFiles.map((file) =>
  isDirectoryEntry(file.path) ? `${file.path}**` : file.path,
);

export const scratchDirectory = ".scratch";

export const exampleFeatureDirectory = "scripts/example-feature";

export const workerOutput = ".cloudflare/output";

export const buildDirectories = [".cloudflare", ".void", ".wrangler", "dist"];

export const ignoredDirectories = [
  ".git",
  "node_modules",
  ...buildDirectories,
  ".tanstack",
  ".tanstack-start",
  scratchDirectory,
  "test-results",
  "playwright-report",
  "coverage",
  ".vitest",
  "tmp",
];

export const typedExtensions = new Set([".cts", ".mts", ".ts", ".tsx"]);

export const lintableExtensions = new Set([...typedExtensions, ".cjs", ".js", ".jsx", ".mjs"]);

export const checkableExtensions = new Set([
  ...lintableExtensions,
  ".css",
  ".html",
  ".json",
  ".jsonc",
  ".md",
  ".yaml",
  ".yml",
]);

export const gitHooksDirectory = ".vite-hooks";

const lintProbeAppFiles = [
  "src/components/icon.tsx",
  "src/components/ui/button.tsx",
  "src/types/**",
];

const toolingPaths = [
  ".agents/hooks/**",
  "lint/**",
  "scripts/**",
  "*.config.ts",
  "env.ts",
  "tsconfig*.json",
  "package.json",
  "package-lock.json",
  ".gitignore",
  ...lintProbeAppFiles,
];

export function isToolingPath(path) {
  return toolingPaths.some((glob) => matchesGlob(path, glob));
}

const docLocations = [
  ".github/ISSUE_TEMPLATE/",
  ".github/PULL_REQUEST_TEMPLATE/",
  `${scratchDirectory}/`,
];
const rootDocs = new Set([
  "AGENTS.md",
  "CLAUDE.md",
  "README.md",
  ".agents/skills/tla-ts/SKILL.md",
  ".github/PULL_REQUEST_TEMPLATE.md",
  ".github/pull_request_template.md",
]);

export const docReason = `Put plans and notes in ${scratchDirectory}/. Add durable rules as types, lint diagnostics or tests. Keep agent instructions in AGENTS.md and link CLAUDE.md to it with @AGENTS.md.`;

export const appUnitTestReason =
  "App code has no unit tests. Test the behavior end to end in e2e/ with Playwright, through the page or through the server's HTTP endpoints.";

export function isMarkdown(path) {
  return /\.(?:md|mdx|mdc)$/i.test(path) || path === ".cursorrules";
}

export function isAllowedDoc(path) {
  return rootDocs.has(path) || docLocations.some((location) => path.startsWith(location));
}

export function isAppUnitTest(path) {
  return /^src\/.+\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path);
}
