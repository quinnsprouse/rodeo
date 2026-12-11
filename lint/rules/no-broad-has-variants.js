import { defineRule } from "vite-plus/lint/plugins";

import { classListVisitor } from "./class-names.js";

const negatedAncestor = /^not-(?:group|peer)-has-/;
const hasVariant = /^(?:not-)?(?:(?:group|peer)-)?(?:not-)?has-/;
const everyChild = /^(?:\*{1,2}|\[&[>_ ]*\*\])$/;
const rootHas = /^\[(?:html|body|:root)[^\]_ ]*:has\(/;

function messageFor(variants) {
  if (variants.some((variant) => rootHas.test(variant))) return "root";
  if (variants.some((variant) => negatedAncestor.test(variant))) return "negated";
  const has = variants.findIndex((variant) => hasVariant.test(variant));
  if (has === -1) return null;
  return variants.slice(has + 1).some((variant) => everyChild.test(variant)) ? "children" : null;
}

export const noBroadHasVariants = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Reject a has- variant that compiles to a selector Chrome can only keep up to date by restyling a whole subtree.",
    },
    messages: {
      negated:
        '"{{token}}" compiles to a :has() selector that ends in *, so on every DOM change Chrome restyles everything under the group, which costs milliseconds per keystroke on a large page. Style the opposite case instead: put the default classes on the element and override them with group-has-[...]: or peer-has-[...]:.',
      children:
        '"{{token}}" styles every child of an element that matches :has(), so on every DOM change Chrome restyles all of them, which costs milliseconds per keystroke on a large page. Mark the parent with group and give each child that changes its own group-has-[...]: class.',
      root: '"{{token}}" hangs :has() on the document root, so every DOM change anywhere makes Chrome check the whole page. Set a data attribute on <html> in the event handler that changes the state, and style from it with in-data-[...]: or group-data-[...]:.',
    },
    schema: [],
  },
  create(context) {
    return classListVisitor((tokens) => {
      for (const { node, token, variants } of tokens) {
        const messageId = messageFor(variants);
        if (messageId !== null) context.report({ node, messageId, data: { token } });
      }
    });
  },
});
