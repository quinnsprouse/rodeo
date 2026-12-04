const splitByResponsibility =
  "Split by responsibility: return early, or move one concern into its own module.";

const kitOwnsUiSdk =
  '"Use Button" means Button from @/components/ui/button, and the message names the kit component even before the kit has one. Add the missing component to src/components/ui, the only folder that imports UI SDK, from @ui-sdk/react/<component>, and build the feature from it.';

export const lintHints = {
  "react-hooks-js(todo)":
    "React Compiler cannot compile this component, often because it calls import() in its body or has a try without a catch. Move an import() to module scope. For a pending flag around an async submit, drop the try/finally and pass an async function to startTransition from useTransition.",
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
    "The Untitled theme replaced Tailwind's default scales, and src/styles/app.css defines its names: text-s not text-sm, rounded-s not rounded-md, font-heavy not font-bold.",
  "landmines(no-flake-masking)":
    "This repo has no flaky-test tracker and no .oxlintrc.jsonc. Fix the wait. The allowlist the message means is suitesThatRunRealProcesses in lint/config.ts.",
  "landmines(no-test-doubles)": "This repo has no MSW. Use the real implementation.",
  "landmines(no-fixed-sleep)":
    "In a browser test, move time with page.clock, not vi.useFakeTimers().",
};

const ruleCode = /[a-z][a-z0-9-]*\([\w-]+\)/g;

export function hintsFor(lintOutput) {
  const reported = new Set(lintOutput.match(ruleCode));
  const hints = Object.entries(lintHints)
    .filter(([rule]) => reported.has(rule))
    .map(([rule, hint]) => `${rule}: ${hint}`);
  return hints.length > 0 ? `\n\nWhat these rules mean in this repo:\n${hints.join("\n")}` : "";
}
