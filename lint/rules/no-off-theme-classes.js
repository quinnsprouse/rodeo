import { defineRule } from "vite-plus/lint/plugins";

import { spacingNamesShadowingContainers, themeClasses } from "#tooling/theme-classes";

import { classListVisitor } from "./class-names.js";

const containerSize = new RegExp(
  String.raw`^(?:min-|max-)?inline-(${spacingNamesShadowingContainers.join("|")})$`,
);
const dividers = new Intl.ListFormat("en", { type: "disjunction" }).format(themeClasses.dividers);
const focusReplacement = /^(?:outline|ring|inset-ring)(?:-|$)/;

function removesOutline(utility) {
  return utility === "outline-none" || utility === "outline-hidden";
}

const checks = [
  {
    messageId: "border",
    matches: (utility) => /^border(?:-[xytrblse])?(?:-[1-9]\d*)?$/.test(utility),
  },
  { messageId: "transitionAll", matches: (utility) => utility === "transition-all" },
  { messageId: "outline", matches: removesOutline },
  {
    messageId: "logicalSize",
    matches: (utility) => spacingNamesShadowingContainers.length > 0 && containerSize.test(utility),
  },
];

function sizeReplacements(utility) {
  const [, side = "", name = ""] = /^(.*inline)-(\w+)$/.exec(utility) ?? [];
  return {
    width: `${side.replace("inline", "w")}-${name}`,
    spacing: `${side}-(--spacing-${name})`,
  };
}

function hasFocusReplacement(tokens) {
  return tokens.some(
    ({ utility, variants }) =>
      variants.some((variant) => variant.includes("focus-visible")) &&
      focusReplacement.test(utility) &&
      !removesOutline(utility),
  );
}

export const noOffThemeClasses = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Reject classes that bypass the theme: CSS borders, transition-all, a removed focus outline, and logical sizes whose names the spacing scale shadows.",
    },
    messages: {
      border: `"{{token}}" draws a CSS border. The theme draws every edge as a box shadow: use ring or inset-ring for an outline, and ${dividers} for a divider. See docs/agents/UI_MOTION.md`,
      transitionAll:
        '"{{token}}" animates every property, layout included. Name what moves with transition-colors, transition-opacity, or transition-transform, and time it with duration-(--motion-duration) ease-(--motion-easing). See docs/agents/UI_MOTION.md',
      outline: `"{{token}}" removes the theme's :focus-visible outline. Delete it, or replace the outline in the same class list with a focus-visible: style such as focus-visible:${themeClasses.focusRing}.`,
      logicalSize:
        "\"{{token}}\" resolves to the spacing scale, because the theme's spacing names shadow Tailwind's container names. Write {{width}} for the container width, or {{spacing}} for the spacing value.",
    },
    schema: [],
  },
  create(context) {
    return classListVisitor((tokens) => {
      const outlineReplaced = hasFocusReplacement(tokens);
      for (const { node, token, utility } of tokens) {
        const check = checks.find(({ matches }) => matches(utility));
        if (check === undefined) continue;
        if (check.messageId === "outline" && outlineReplaced) continue;
        context.report({
          node,
          messageId: check.messageId,
          data: { token, ...sizeReplacements(utility) },
        });
      }
    });
  },
});
