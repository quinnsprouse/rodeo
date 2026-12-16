import type { OxlintConfig } from "vite-plus/lint";

const uiSdkPackages = ["@ui-sdk/react", "@ui-sdk/core"];

// why: Left to find the kit's files itself, outtrue sends a native checkbox to Input as soon as
// the kit has an Input and no Checkbox, and reads any fixed inset-0 layer as a rebuilt Dialog
// as soon as the kit has one. Every control is named here and the overlay guess is off.
const kitComponentForEachNativeControl = {
  button: "Button",
  input: "Input",
  "input[type=checkbox]": "Checkbox",
  "input[type=radio]": "Radio",
  "input[type=range]": "Slider",
  "input[type=file]": "",
  "input[type=hidden]": "",
  select: "Select",
  textarea: "Textarea",
};

export const designSystemRules: NonNullable<OxlintConfig["rules"]> = {
  "outtrue/aria-label-needs-role": "error",
  "outtrue/complete-truncation": "error",
  "outtrue/dialog-needs-name": "error",
  "outtrue/image-needs-name": "error",
  "outtrue/inert-when-invisible": "error",
  "outtrue/minmax-fr-tracks": "error",
  "outtrue/no-dangling-label": "error",
  "outtrue/no-dead-variants": "error",
  "outtrue/no-hidden-focusable": "error",
  "outtrue/no-hidden-live-region": "error",
  "outtrue/no-squashed-icons": ["error", { icons: ["@/components/icon", "@hugeicons/react"] }],
  "outtrue/no-sticky-hover": "error",
  "outtrue/reduced-motion-scroll": "error",
  "outtrue/reveal-on-focus": "error",
  "outtrue/stable-live-region": "error",
  "outtrue/transition-covers-change": "error",
  "outtrue/unique-layout-id": "error",
  "outtrue/valid-transition-list": "error",

  "outtrue/closed-variants": "error",
  "outtrue/icon-button-label": "error",
  "outtrue/no-boolean-variants": "error",
  "outtrue/no-important": "error",
  "outtrue/no-reach-in-selectors": "error",
  "outtrue/no-rebuilt-primitives": [
    "error",
    { elements: kitComponentForEachNativeControl, overlay: "" },
  ],
  "outtrue/primitive-naming": "error",
  "outtrue/wrapped-libraries": ["error", { libraries: uiSdkPackages }],
};

export const declinedDesignSystemRules = {
  "outtrue/antialiased-on-root":
    "The base layer already sets smoothing on body. Repeating it locally does not change the surrounding text weight.",
  "outtrue/concentric-border-radius":
    "The kit uses named radii. The exact difference between an outer radius and its padding can fall between those steps.",
  "outtrue/contain-overlay-scroll":
    "Revisit with the first scrolling overlay. The kit has no overlay and the rule has no knowledge of UI SDK scroll locks.",
  "outtrue/dark-variant-matches-theme":
    "The theme combines light-dark(), explicit classes and a system fallback. Checking a single selector misses that behavior, which the theme tests exercise in a browser.",
  "outtrue/descriptive-link-text":
    "The rule catches generic links, including TanStack Link. It also rejects short links whose destination the surrounding sentence explains.",
  "outtrue/dev-only-imports":
    "There are no dev-only routes or tools to list. Its suggested process.env guard is forbidden in client modules.",
  "outtrue/disable-needs-reason":
    "rodeo/no-disable-directives rejects inline suppression even with a reason. Record a proven exception in lint/exceptions.ts.",
  "outtrue/font-preload-crossorigin":
    "TanStack emits the objects returned by preloadFont in src/config/fonts.ts. The rule checks only link elements in JSX.",
  "outtrue/input-autocomplete":
    "It checks native inputs only. A field in the kit can serve different forms, and its caller knows the autocomplete purpose.",
  "outtrue/label-in-name":
    "It checks literal anchors and buttons but skips the kit Button and TanStack Link. Test their rendered names in the browser.",
  "outtrue/lazy-motion-features":
    "MotionProvider loads features from an async map, which the rule cannot follow. A fixed feature set would reject valid per-route choices.",
  "outtrue/link-for-navigation":
    "It skips TanStack navigate({ to }) and duplicates rodeo/no-window-navigation for window.location.assign.",
  "outtrue/logical-properties":
    "The fix changes rounded-l to rounded-s. Both are full radii in this theme, so that shrinks all corners from 17px to 6px.",
  "outtrue/min-hit-area":
    "It measures native button and anchor classes but misses size-4 on the kit Button and TanStack Link, and cannot measure surrounding space.",
  "outtrue/muted-autoplay":
    "There is no video yet. Revisit together with pausable-video when the starter includes autoplay.",
  "outtrue/no-comments":
    "It rejects the why: explanations that rodeo/no-comments checks against the named external cause.",
  "outtrue/no-disabled-submit":
    "It imposes a validation flow. The starter protects consequential actions and leaves form validation to the feature.",
  "outtrue/no-double-disabled":
    "It skips the kit Button and its UI SDK primitive. A native control outside the kit already fails.",
  "outtrue/no-link-in-button-part":
    "It targets Base UI parts. The kit uses UI SDK and has no close part to configure.",
  "outtrue/no-low-level-font-settings":
    "The kit uses font utilities and the font pipeline reads stylesheet features. Inline font settings already fail style lint.",
  "outtrue/no-measure-on-animated":
    "The starter has no useMeasure hook. Revisit if a component measures with one.",
  "outtrue/no-number-input-for-codes":
    "Revisit with the first code field. It matches native input elements and cannot see the autocomplete token passed to a kit wrapper.",
  "outtrue/no-paste-block":
    "Revisit with the first text field. The rule also flags cancellation on arbitrary containers whose paste behavior is unrelated to form entry.",
  "outtrue/no-press-when-disabled":
    "The kit Button uses translate on press. This rule checks scale and skips the UI SDK primitive the kit wraps.",
  "outtrue/no-redundant-aria-label":
    "Repeating the visible name is harmless and can keep a control's name stable as its contents change.",
  "outtrue/no-theme-switch-transition":
    "The starter sets the theme itself and has no next-themes provider.",
  "outtrue/no-transition-all":
    "rodeo/no-off-theme-classes already rejects transition-all with the theme's timing tokens. shadcn/no-inline-styles covers inline transitions.",
  "outtrue/origin-from-trigger":
    "This rule knows Base UI and Radix popup parts. The kit uses UI SDK.",
  "outtrue/overlay-fits-viewport":
    "Revisit with the first fixed overlay in the kit. A centered element with a known amount of content can already fit the viewport.",
  "outtrue/pausable-video":
    "The starter has no video. Its pause control manages animations outside this rule's scope.",
  "outtrue/reduced-motion-guard":
    "MotionProvider sets reducedMotion once, so this rule accepts animated elements even outside the provider.",
  "outtrue/restricted-classes":
    "There is no extra class replacement list. rodeo/no-off-theme-classes checks context such as a replacement focus ring.",
  "outtrue/scoped-imports":
    "lint/layers.ts and wrapped-libraries already restrict imports by layer and include the special cases for the kit and server modules.",
  "outtrue/sized-next-image":
    "TanStack Start uses no next/image. React Doctor checks dimensions on the images the app renders.",
  "outtrue/smart-punctuation":
    "The fix changes straight quotes in displayed code to curly quotes, including code set in the theme's font-data.",
  "outtrue/tabular-numbers":
    "It flags a timer set in the theme's monospaced font-data, whose digits already have equal widths.",
  "outtrue/text-contrast":
    "It misses colors split between parent and child and can miss a kit variant at text-m. Keep the rendered axe checks in both themes.",
  "outtrue/text-wrap":
    "The theme sets text-wrap: pretty on html. The rule treats that as covering even the headings.",
  "outtrue/touch-action-on-drag":
    "Revisit with the first drag control. It catches onPan but skips Motion drag on its own, and pointer movement can also track hover.",
  "outtrue/visible-focus":
    "rodeo/no-off-theme-classes checks outline-none and outline-hidden, including on components, and requires a focus-visible replacement.",

  "outtrue/classname-passthrough":
    "Any reference to className satisfies it, and a destructured className that is never used is already an unused-variable error.",
  "outtrue/complete-composition":
    "It reports nothing until each component's required parts are listed, and no kit component requires a particular child yet. Turn it on with the first one that does.",
  "outtrue/index-in-sync":
    "The kit is a handful of files. An index is worth keeping in sync once the kit is large enough to scan badly.",
  "outtrue/known-tokens":
    "shadcn/no-raw-colors and shadcn/no-unknown-classes already reject a class the theme does not define.",
  "outtrue/layout-only-classname":
    "shadcn/no-restyle already rejects restyling a kit component and names the variants to use instead, so most mistakes would get two errors.",
  "outtrue/no-cross-surface-imports":
    "src/components has one folder beside the kit, so there are no two features to keep apart, and lint/layers.ts already draws the kit, app, and demo boundaries.",
  "outtrue/no-deprecated":
    "It needs a map of renamed components, props, or imports, and the starter has none. typescript/no-deprecated covers annotated APIs.",
  "outtrue/no-duplicate-primitives":
    "A matching file name does not prove a copy, and a renamed copy passes.",
  "outtrue/no-inline-style":
    "shadcn/no-inline-styles reports the same mistake and teaches the CSS custom property that fixes it.",
  "outtrue/no-raw-values":
    "shadcn/no-raw-colors and shadcn/no-arbitrary-values already reject raw colors and appearance values. This rule also rejects layout lengths such as max-w-[520px], which the starter allows, and its fix renames the number to max-w-130.",
  "outtrue/no-template-classname":
    "Its fix is to wrap the template in cn(), which hides an interpolated class without making it one Tailwind can see.",
  "outtrue/no-theme-overrides":
    "The theme permits a dark variant to change the contrast of a ring or label on a different surface.",
  "outtrue/one-way-imports":
    "lint/layers.ts enforces the same direction and also knows the demo boundary, server modules, and the Icon import the kit is allowed.",
  "outtrue/prefer-shorthand":
    "The choice between h-screen and h-dvh depends on whether the design should resize when browser controls move.",
  "outtrue/semantic-tokens-only":
    "The Untitled theme names its own steps neutral-4 and neutral-6, and src/styles/app.css exposes them on purpose. The rule reads them as Tailwind's raw palette.",
};
