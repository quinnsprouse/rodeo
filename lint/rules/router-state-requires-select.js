import { defineRule } from "vite-plus/lint/plugins";

const router = "@tanstack/react-router";
const examples = {
  useRouterState: "useRouterState({ select: (state) => state.location.pathname })",
  useMatches: "useMatches({ select: (matches) => matches.at(-1)?.routeId })",
};

function importedName(specifier) {
  if (specifier.type !== "ImportSpecifier") return null;
  return specifier.imported.type === "Identifier"
    ? specifier.imported.name
    : specifier.imported.value;
}

function propertyName(property) {
  if (property.type !== "Property" || property.computed) return null;
  return property.key.type === "Identifier" ? property.key.name : String(property.key.value);
}

function selects(options) {
  if (options === undefined) return false;
  if (options.type !== "ObjectExpression") return true;
  return options.properties.some(
    (property) => property.type === "SpreadElement" || propertyName(property) === "select",
  );
}

export const routerStateRequiresSelect = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Read the router's state through select, so a component re-renders for what it uses.",
    },
    messages: {
      select:
        "{{hook}}() without select re-renders this component on every router update: each navigation, each pending state, and each link a pointer preloads. Pass select and return only what the component reads, such as {{example}}. select may return an object, because the router keeps its identity until a field changes.",
    },
    schema: [],
  },
  create(context) {
    const hooks = new Map();
    return {
      ImportDeclaration(node) {
        if (node.source.value !== router || node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          const name = importedName(specifier);
          if (name !== null && Object.hasOwn(examples, name)) hooks.set(specifier.local.name, name);
        }
      },
      CallExpression(node) {
        if (node.callee.type !== "Identifier") return;
        const hook = hooks.get(node.callee.name);
        if (hook === undefined || selects(node.arguments[0])) return;
        context.report({ node, messageId: "select", data: { hook, example: examples[hook] } });
      },
    };
  },
});
