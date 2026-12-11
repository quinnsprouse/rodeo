import { defineRule } from "vite-plus/lint/plugins";

import { classListVisitor } from "./class-names.js";

export const layoutProperty =
  /^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|top|right|bottom|left|inset(?:-.+)?|margin(?:-.+)?|padding(?:-.+)?|(?:row-|column-)?gap|font-size|line-height|flex-basis|grid-template-(?:rows|columns)|border(?:-.+)?-width)$/;

function transitionedProperties(utility) {
  const [, list] = /^transition-\[(.+)\]$/.exec(utility) ?? [];
  if (list !== undefined) return list.split(",");
  const [, value] = /^\[transition(?:-property)?:(.+)\]$/.exec(utility) ?? [];
  return value === undefined ? [] : value.split(/[,_]/);
}

export const noLayoutTransitionClasses = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Reject a class that transitions a layout property, which lays the page out again on every frame.",
    },
    messages: {
      layout:
        '"{{token}}" transitions {{property}}, so the browser lays out the page again on every frame. Move the element with translate, resize it with scale, and fade it with opacity, which animate off the main thread: a bar that fills is origin-left scale-x-(--progress) with transition-transform. For a size that follows its content, render m.div with the layout prop from motion/react-m under MotionProvider, which animates it with a transform. A panel that opens and closes is a kit component, such as Collapsible from UI SDK, and src/components/ui may transition its measured height. See docs/agents/UI_MOTION.md',
    },
    schema: [],
  },
  create(context) {
    return classListVisitor((tokens) => {
      for (const { node, token, utility } of tokens) {
        const property = transitionedProperties(utility).find((name) => layoutProperty.test(name));
        if (property !== undefined) {
          context.report({ node, messageId: "layout", data: { token, property } });
        }
      }
    });
  },
});
