import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { useCapture } from "./capture";
import { baseURL } from "./environment";
import { expect, test } from "./fixtures";

test.describe("capture reviews", () => {
  test.describe.configure({ mode: "default" });
  const { captureWith, artifact } = useCapture();

  test("replays all saved checkpoints after a restart and writes a test only once", async () => {
    const toggle = 'button[aria-label^="Switch to"]';
    const from = 'role=button[name="Switch to dark theme"s]';
    const to = 'role=button[name="Switch to light theme"s]';
    const saved = await captureWith(
      "/",
      "--of",
      toggle,
      "--shot",
      "before",
      "--click",
      from,
      "--expect",
      to,
      "--save",
      "theme",
    );
    const baseline = artifact("reviews", "theme", "baseline.json");
    const original = readFileSync(baseline, "utf8");
    expect(saved.stdout).toContain(baseline);
    expect(original).not.toContain(baseURL);
    await captureWith("--stop");
    const again = await captureWith("--again", "theme", "--test", "switch-theme", "--json");
    const testFile = artifact("tests", "switch-theme.spec.ts");
    const result: unknown = JSON.parse(again.stdout);
    expect(result).toMatchObject({
      ok: true,
      changed: 0,
      test: testFile,
      variants: [
        {
          comparison: [
            { shot: "before", changed: false },
            { shot: null, changed: false },
          ],
        },
      ],
    });
    const source = readFileSync(testFile, "utf8");
    expect(source).toContain('from "./fixtures"');
    expect(source).toContain("Switch to dark theme");
    expect(source).toContain("Switch to light theme");
    expect(source).toContain(".toBeVisible()");
    const duplicate = await captureWith("--again", "theme", "--test", "switch-theme").catch(
      (error: unknown) => error,
    );
    expect(duplicate).toMatchObject({ code: 1, stdout: expect.stringContaining("already exists") });
    const replace = await captureWith("/", "--save", "theme").catch((error: unknown) => error);
    expect(replace).toMatchObject({ code: 1, stdout: expect.stringContaining("already exists") });
    expect(readFileSync(baseline, "utf8")).toBe(original);
    const file = saved.stdout.split("\n").find((line) => line.endsWith(".png")) ?? "";
    writeFileSync(file, "corrupted");
    const broken = await captureWith("--again", "theme").catch((error: unknown) => error);
    expect(broken).toMatchObject({
      code: 1,
      stdout: expect.stringContaining("differs from the baseline"),
    });
  });

  test("a failed expectation saves neither a baseline nor a passing test", async () => {
    const attempt = await captureWith(
      "/",
      "--save",
      "failed",
      "--test",
      "failed",
      "--expect",
      "#no-such-outcome",
      "--json",
    ).catch((error: unknown) => error);
    expect(attempt).toMatchObject({
      code: 1,
      stdout: expect.stringContaining("--expect #no-such-outcome"),
    });
    expect(existsSync(artifact("reviews", "failed", "baseline.json"))).toBe(false);
    expect(existsSync(artifact("tests", "failed.spec.ts"))).toBe(false);
  });
});
