import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { fontOutputs } from "#tooling/project";
import { startBuiltServer } from "#tooling/server";

import { auditFonts } from "./audit.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));

function runStep(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const fontImports = "src/config/fonts.ts";
const importedFont = /"@\/assets\/fonts\/([^"?]+)\?url"/g;

function importsWithoutAFile() {
  const source = readFileSync(join(root, fontImports), "utf8");
  return Array.from(source.matchAll(importedFont), ([, file]) => file).filter(
    (file) => !existsSync(join(root, fontOutputs.fonts, file)),
  );
}

function writtenFonts() {
  return readdirSync(join(root, fontOutputs.fonts))
    .filter((file) => file.endsWith("-core.woff2"))
    .join(", ");
}

const missingBeforeBuild = importsWithoutAFile();
if (missingBeforeBuild.length > 0) {
  console.error(
    `${fontImports} imports ${missingBeforeBuild.join(", ")}, and ${fontOutputs.fonts} has no such file. This command builds the app before it writes the fonts, so the build would fail. Import files that exist until it has run: ${writtenFonts()}.`,
  );
  process.exit(1);
}

runStep(process.execPath, ["scripts/run-verification.mjs", "--ignore-depends-on", "verify:build"]);

const server = await startBuiltServer({ root });
try {
  await auditFonts({ root, origin: server.origin, usageFile: fontOutputs.usage });
} finally {
  await server.stop();
}
runStep("vp", ["fmt", fontOutputs.usage]);

runStep("uv", [
  "run",
  "--script",
  "scripts/fonts/subset.py",
  "--usage",
  fontOutputs.usage,
  "--fonts",
  fontOutputs.fonts,
  "--stylesheet",
  fontOutputs.stylesheet,
  ...process.argv.slice(2),
]);
runStep("vp", ["fmt", fontOutputs.stylesheet]);

const missingAfterSubset = importsWithoutAFile();
if (missingAfterSubset.length > 0) {
  console.error(
    `\nThe fonts are written, and one step is left. ${fontImports} imports ${missingAfterSubset.join(", ")}, which no face in scripts/fonts/config.json writes any more. Import from these instead: ${writtenFonts()}.`,
  );
  process.exitCode = 1;
}
