import { defineRule } from "vite-plus/lint/plugins";

const memoizers = new Set(["useMemo", "useCallback", "memo"]);

function importedName(specifier) {
  if (specifier.type !== "ImportSpecifier") return null;
  const { imported } = specifier;
  return imported.type === "Identifier" ? imported.name : imported.value;
}

function propertyName(key) {
  if (key.type === "Identifier") return key.name;
  return key.type === "Literal" ? key.value : null;
}

export const noManualMemoization = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Leave memoization to React Compiler; useMemo, useCallback, and memo add nothing for speed.",
    },
    messages: {
      manual:
        "React Compiler already memoizes this, so `{{name}}` adds nothing for speed. Delete it and write the value or function inline. If an API needs a guaranteed stable identity, such as a ref callback that must not run again, add a file-scoped exception with its why to lint/exceptions.ts.",
    },
    schema: [],
  },
  create(context) {
    const reactNamespaces = new Set();
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "react" || node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          const name = importedName(specifier);
          if (name === null) reactNamespaces.add(specifier.local.name);
          else if (memoizers.has(name) && specifier.importKind !== "type") {
            context.report({ node: specifier, messageId: "manual", data: { name } });
          }
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type !== "ObjectPattern" ||
          node.init?.type !== "Identifier" ||
          !reactNamespaces.has(node.init.name)
        ) {
          return;
        }
        for (const property of node.id.properties) {
          const name = property.type === "Property" ? propertyName(property.key) : null;
          if (memoizers.has(name))
            context.report({ node: property, messageId: "manual", data: { name } });
        }
      },
      MemberExpression(node) {
        if (
          !node.computed &&
          node.object.type === "Identifier" &&
          reactNamespaces.has(node.object.name) &&
          node.property.type === "Identifier" &&
          memoizers.has(node.property.name)
        ) {
          context.report({ node, messageId: "manual", data: { name: node.property.name } });
        }
      },
    };
  },
});
