import { stripVTControlCharacters } from "node:util";

import { tailwindClassesTheThemeReplaced } from "./theme-classes.mjs";

const splitByResponsibility =
  "Split by responsibility: return early, or move one concern into its own module.";

const kitOwnsUiSdk =
  '"Use Button" means Button from @/components/ui/button, and the message names the kit component even before the kit has one. Add the missing component to src/components/ui, the only folder that imports UI SDK, from @ui-sdk/react/<component>, and build the feature from it.';

export const lintHints = {
  "react(todo)":
    "React Compiler cannot compile this component, often because it calls import() in its body or has a try without a catch. Move an import() to module scope. For a pending flag around an async submit, drop the try/finally and pass an async function to startTransition from useTransition.",
  "react-doctor(tanstack-start-loader-parallel-fetch)":
    "Start requests that don't need each other's result together: const [user, stats] = await Promise.all([getUser(), getStats()]). A check that must finish first, such as a redirect for a signed-out visitor, goes in beforeLoad. When the page can show before a request finishes, return its promise without awaiting it and read it with use() inside SkeletonSuspense.",
  "react-doctor(rerender-lazy-state-init)":
    "Pass a function, and React calls it once: useState(() => buildIndex()).",
  "react-doctor(no-permanent-will-change)":
    "Delete the class. The browser gives an element its own layer while its transform or opacity animates.",
  "jsx-a11y(label-has-associated-control)":
    "The rule cannot see htmlFor through {...props}, so skip shadcn's Label wrapper. Wrap the control in a native <label>, or give the control an id from useId() and point <label htmlFor> at it. UI SDK's Field with FieldLabel passes too.",
  "design-system(no-rebuilt-primitives)": kitOwnsUiSdk,
  "design-system(wrapped-libraries)": kitOwnsUiSdk,
  "design-system(closed-variants)":
    "variant and size take a fixed set of names. A kit component that forwards HTML's numeric size needs an entry in lint/exceptions.ts.",
  "design-system(icon-button-label)":
    "Give the icon-only Button an aria-label. A browser agent finds the button by that name too.",
  "typescript(no-deprecated)":
    "For FormEvent the message drops the replacement: type a submit handler with SubmitEvent<HTMLFormElement>.",
  "eslint(no-warning-comments)": "Finish the work. Rewording the note does not pass.",
  "landmines(no-silent-catch)":
    "Name the rejections the code expects and rethrow the rest, as src/components/theme-toggle.tsx does for a click sound the browser blocks.",
  "eslint(complexity)": splitByResponsibility,
  "eslint(max-depth)": splitByResponsibility,
  "eslint(max-lines)": splitByResponsibility,
  "shadcn(no-unknown-classes)":
    "src/styles/app.css defines every class name the theme has, so a Tailwind default it replaced is unknown, and the error names the theme's class to use instead. A design that needs a new size, color, or radius gets a token there first.",
  "shadcn(no-arbitrary-values)":
    "A length goes on the numeric scale, where one step is 4px: gap-3.5, not gap-[14px]. Brackets stay for layout the scale cannot express, such as max-w-[520px] and grid-cols-[1fr_2fr]. A type size, color, radius, or shadow takes a name from src/styles/app.css, so add a token there when the design needs a new one.",
  "shadcn(no-raw-colors)":
    "Give the color a token in src/styles/app.css and use its class. A size reported here as a color, such as text-sm, is a Tailwind default the theme does not define. Artwork copied as drawn, such as an illustration's SVG, keeps its colors through an entry for its folder in lint/exceptions.ts.",
  "landmines(no-flake-masking)":
    "This repo has no flaky-test tracker and no .oxlintrc.jsonc. Fix the wait. The allowlist the message means is suitesThatRunRealProcesses in lint/config.ts.",
  "landmines(no-test-doubles)": "This repo has no MSW. Use the real implementation.",
  "landmines(no-fixed-sleep)":
    "In a browser test, move time with page.clock, not vi.useFakeTimers().",
};

const ruleCode = /[a-z][a-z0-9-]*\([\w-]+\)/g;
const unknownClass =
  /"(?<written>[^"\s]+)" is not a class this project's Tailwind knows, so no CSS is generated for it\.(?<suggestion>.*)$/;
const classParts = /^(?<variants>(?:[^:]+:)*)(?<important>!?)(?<utility>[^!:]+)(?<trailing>!?)$/;

function themeReplacement(written) {
  const parts = classParts.exec(written)?.groups;
  const replacement =
    parts && Object.hasOwn(tailwindClassesTheThemeReplaced, parts.utility)
      ? tailwindClassesTheThemeReplaced[parts.utility]
      : undefined;
  if (!parts || replacement === undefined) return undefined;
  return `${parts.variants}${parts.important}${replacement}${parts.trailing}`;
}

function explainLine(line) {
  const match = unknownClass.exec(line);
  const replacement = match && themeReplacement(match.groups.written);
  if (!replacement) return line;
  const { suggestion } = match.groups;
  const styleStart = suggestion.indexOf("\u001b");
  const trailingStyle = styleStart === -1 ? "" : suggestion.slice(styleStart);
  const kept = line.slice(0, match.index + match[0].length - suggestion.length);
  return `${kept} The theme replaced it: use "${replacement}".${trailingStyle}`;
}

function hintBlock(reported) {
  const hints = Object.entries(lintHints)
    .filter(([rule]) => reported.has(rule))
    .map(([rule, hint]) => `${rule}: ${hint}`);
  return hints.length > 0 ? `\n\nWhat these rules mean in this repo:\n${hints.join("\n")}` : "";
}

export function diagnosticReader() {
  const reported = new Set();
  return {
    line(text) {
      for (const code of stripVTControlCharacters(text).match(ruleCode) ?? []) reported.add(code);
      return explainLine(text);
    },
    hints: () => hintBlock(reported),
  };
}

export function explainDiagnostics(output) {
  const reader = diagnosticReader();
  const lines = String(output).split("\n");
  return { output: lines.map((line) => reader.line(line)).join("\n"), hints: reader.hints() };
}
