import type { OxlintOverride } from "vite-plus/lint";

import type { LintNamespace } from "./config";
import type { pluginName, RodeoRuleId } from "./rodeo-rules";

const doctorNamespace = "react-doctor";

type OxlintRuleId = `${Exclude<LintNamespace, typeof pluginName>}/${string}`;
type DoctorRuleId = `${typeof doctorNamespace}/${string}`;
type RuleId = RodeoRuleId | OxlintRuleId | DoctorRuleId;

type LintException = { files: string[]; rules: RuleId[]; why: string };

export const exceptions: LintException[] = [
  {
    files: ["src/config/env.ts"],
    rules: ["rodeo/no-import-meta-env"],
    why: "Vite exposes VITE_* variables only on import.meta.env, so the module that parses them into clientEnv has to read it.",
  },
  {
    files: ["src/**/stickers/**"],
    rules: ["shadcn/no-raw-colors"],
    why: "Stickers are fixed artwork, like an image, so their colors stay the same in light and dark mode instead of following the theme tokens.",
  },
  {
    files: ["src/hooks/use-copy-command.ts"],
    rules: ["typescript/no-deprecated"],
    why: "Safari exposes navigator.clipboard only on HTTPS pages, so the copy button falls back to document.execCommand, the only copy API left on plain-HTTP previews.",
  },
  {
    files: ["scripts/fonts/audit.mjs"],
    rules: ["unicorn/consistent-function-scoping"],
    why: "Playwright serializes the function passed to page.evaluate and runs it in the browser, so its helpers must be nested inside it to exist there.",
  },
  {
    files: ["scripts/lib/capture-page.mjs", "scripts/lib/capture-settle.mjs"],
    rules: ["landmines/no-fixed-sleep"],
    why: "A video records the page in real time, so a wait in it, and the hold on its last frame, have to take as long as they say.",
  },
  {
    files: ["scripts/fonts/audit.mjs"],
    rules: ["landmines/no-fixed-sleep"],
    why: "The font audit samples which glyphs a page draws while its animations play, so real time has to pass between samples.",
  },
  {
    files: ["e2e/**"],
    rules: ["landmines/no-test-doubles"],
    why: "A browser test reaches an error the browser controls, such as a denied clipboard, only by stubbing that API with page.addInitScript, as docs/agents/TESTING.md teaches.",
  },
  {
    files: ["e2e/**"],
    rules: ["landmines/no-conditional-expect"],
    why: "Playwright's own rule already rejects a conditional expect in a browser test, and the landmines message tells the author to call expect.assertions, which Playwright's expect lacks.",
  },
  {
    files: ["e2e/demo-philosophy.spec.ts"],
    rules: ["rodeo/no-raised-test-timeout"],
    why: "A philosophy figure plays for several seconds after the reader reaches it, longer than Playwright waits for one assertion, and its last frame is the only thing that says it finished.",
  },
  {
    files: ["src/components/motion-provider.tsx"],
    rules: ["rodeo/no-heavy-motion-imports"],
    why: "MotionProvider is the one place that renders LazyMotion, so every m component under it loads its features on demand and honors reduced motion.",
  },
  {
    files: ["src/hooks/use-web-animation.ts"],
    rules: ["rodeo/no-manual-memoization"],
    why: "React runs a ref callback again whenever its identity changes, which would restart the animation, so the hook returns one whose identity is guaranteed instead of left to React Compiler.",
  },
  {
    files: ["src/lib/agent-bridge.ts"],
    rules: ["design-system/wrapped-libraries"],
    why: "UI SDK's agent entry is the bridge to WebMCP, not a component, so the kit has nothing to wrap.",
  },
  {
    files: ["src/demo/landing/checks-demo.tsx"],
    rules: ["design-system/wrapped-libraries"],
    why: "The demo's stage switcher draws a one-off clipped indicator. The kit gets tabs when an app needs them.",
  },
  {
    files: ["src/demo/landing/swap-sentence.tsx"],
    rules: ["design-system/wrapped-libraries"],
    why: "The hero chip is a one-off control set inside a sentence, with a face the kit's Button does not have, and it still has to be a UI SDK button so an agent can press it.",
  },
  {
    files: ["src/demo/landing/swap-chip-motion.tsx"],
    rules: ["react-doctor/no-layout-property-animation"],
    why: "CSS cannot composite width, and the hero chip has to resize so the sentence reflows around each word.",
  },
];

function runsInOxlint(rule: RuleId) {
  return !rule.startsWith(`${doctorNamespace}/`);
}

export function lintExceptions(): OxlintOverride[] {
  return exceptions.flatMap(({ files, rules }) => {
    const oxlintRules = rules.filter(runsInOxlint);
    if (oxlintRules.length === 0) return [];
    return [{ files, rules: Object.fromEntries(oxlintRules.map((rule) => [rule, "off"])) }];
  });
}
