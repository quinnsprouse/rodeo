import { defineRule } from "vite-plus/lint/plugins";

const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect", "useInsertionEffect"]);

function staticName(node, computed) {
  if (!computed && node.type === "Identifier") return node.name;
  return node.type === "Literal" && typeof node.value === "string" ? node.value : null;
}

export const noEffects = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Effects are banned; every use has a replacement that says what the code is for.",
    },
    messages: {
      effect:
        "{{hook}} is banned. Derive the value during render, do the work in the event handler that causes it, load data in a route loader, read browser state, a subscription, or a ticking timer through useSyncExternalStore, and do DOM work in a ref callback written as a plain function. See docs/agents/REACT_PATTERNS.md",
    },
    schema: [],
  },
  create(context) {
    function check(node, name) {
      if (name !== null && EFFECT_HOOKS.has(name)) {
        context.report({ node, messageId: "effect", data: { hook: name } });
      }
    }

    return {
      ImportSpecifier(node) {
        check(node, staticName(node.imported, false));
      },
      MemberExpression(node) {
        check(node.property, staticName(node.property, node.computed));
      },
      Property(node) {
        if (node.parent.type === "ObjectPattern")
          check(node.key, staticName(node.key, node.computed));
      },
    };
  },
});
