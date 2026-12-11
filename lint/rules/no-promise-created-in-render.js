import { defineRule } from "vite-plus/lint/plugins";

const wrappers = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "ParenthesizedExpression",
]);
const createsPromise = new Set(["CallExpression", "NewExpression", "ImportExpression"]);

function unwrap(node) {
  return wrappers.has(node.type) ? unwrap(node.expression) : node;
}

function importedName(specifier) {
  if (specifier.type !== "ImportSpecifier") return null;
  return specifier.imported.type === "Identifier"
    ? specifier.imported.name
    : specifier.imported.value;
}

export const noPromiseCreatedInRender = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "use() must read a promise that was created once, outside render.",
    },
    messages: {
      created:
        "use() receives a promise that this render creates, so every render starts the work again and the component suspends forever. Create the promise once, outside render: return it from the route loader without awaiting it, pass it down as a prop, and call use(promise) on the prop, inside SkeletonSuspense from skullet/react. See docs/agents/UI_MOTION.md",
    },
    schema: [],
  },
  create(context) {
    const useNames = new Set();
    const reactNamespaces = new Set();

    function isUse(callee) {
      if (callee.type === "Identifier") return useNames.has(callee.name);
      return (
        callee.type === "MemberExpression" &&
        !callee.computed &&
        callee.object.type === "Identifier" &&
        reactNamespaces.has(callee.object.name) &&
        callee.property.type === "Identifier" &&
        callee.property.name === "use"
      );
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== "react" || node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          const name = importedName(specifier);
          if (name === null) reactNamespaces.add(specifier.local.name);
          else if (name === "use") useNames.add(specifier.local.name);
        }
      },
      CallExpression(node) {
        const [argument] = node.arguments;
        if (!argument || argument.type === "SpreadElement" || !isUse(node.callee)) return;
        if (createsPromise.has(unwrap(argument).type)) {
          context.report({ node: argument, messageId: "created" });
        }
      },
    };
  },
});
