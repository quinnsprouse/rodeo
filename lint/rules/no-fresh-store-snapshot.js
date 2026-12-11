import { defineRule } from "vite-plus/lint/plugins";

import { calleeName, isFunction } from "./ast.js";

const wrappers = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "ParenthesizedExpression",
]);
const copyingMethods = new Set([
  "map",
  "filter",
  "slice",
  "concat",
  "flat",
  "flatMap",
  "toSorted",
  "toReversed",
  "toSpliced",
  "with",
  "keys",
  "values",
  "entries",
  "fromEntries",
  "assign",
  "from",
  "of",
  "parse",
  "structuredClone",
]);
const snapshotArguments = [
  { index: 1, name: "getSnapshot" },
  { index: 2, name: "getServerSnapshot" },
];

function unwrap(node) {
  return wrappers.has(node.type) ? unwrap(node.expression) : node;
}

function freshKind(expression) {
  const node = unwrap(expression);
  if (node.type === "ObjectExpression") return "object";
  if (node.type === "ArrayExpression") return "array";
  if (node.type === "NewExpression") return "object";
  if (node.type === "CallExpression" && copyingMethods.has(calleeName(node.callee))) {
    return "value";
  }
  if (node.type === "ConditionalExpression") {
    return freshKind(node.consequent) ?? freshKind(node.alternate);
  }
  if (node.type === "LogicalExpression") return freshKind(node.left) ?? freshKind(node.right);
  return null;
}

function returnedExpressions(node, found = []) {
  if (node.type === "ReturnStatement" && node.argument) found.push(node.argument);
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent") continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === "string" && !isFunction(child)) {
        returnedExpressions(child, found);
      }
    }
  }
  return found;
}

function results(fn) {
  return fn.body.type === "BlockStatement" ? returnedExpressions(fn.body) : [fn.body];
}

function propertyName(node) {
  if (node.computed) return null;
  if (node.key.type === "Identifier") return node.key.name;
  return node.key.type === "Literal" ? String(node.key.value) : null;
}

function referencedName(node) {
  if (node.type === "Identifier") return node.name;
  if (node.type === "MemberExpression" && !node.computed && node.property.type === "Identifier") {
    return node.property.name;
  }
  return null;
}

export const noFreshStoreSnapshot = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "A useSyncExternalStore snapshot must return the same value until the store changes.",
    },
    messages: {
      fresh:
        "{{argument}} returns a new {{kind}} on every call. React compares snapshots with Object.is, so a new one each time re-renders the component until React throws. Keep the snapshot in a variable that the store replaces only when the value changes, and return that variable, as src/hooks/use-play-on-view.ts does. To read two values, call useSyncExternalStore once for each and return a string, number, or boolean.",
    },
    schema: [],
  },
  create(context) {
    const functionsByName = new Map();
    const snapshots = [];

    function remember(name, fn) {
      if (name !== null && fn && isFunction(fn)) {
        functionsByName.set(name, [...(functionsByName.get(name) ?? []), fn]);
      }
    }

    function snapshotFunctions(node) {
      const argument = unwrap(node);
      if (isFunction(argument)) return [argument];
      return functionsByName.get(referencedName(argument)) ?? [];
    }

    return {
      FunctionDeclaration(node) {
        remember(node.id?.name ?? null, node);
      },
      VariableDeclarator(node) {
        if (node.id.type === "Identifier" && node.init) remember(node.id.name, unwrap(node.init));
      },
      Property(node) {
        if (node.parent.type === "ObjectExpression") remember(propertyName(node), node.value);
      },
      CallExpression(node) {
        if (calleeName(node.callee) !== "useSyncExternalStore") return;
        for (const { index, name } of snapshotArguments) {
          const argument = node.arguments[index];
          if (argument && argument.type !== "SpreadElement") snapshots.push({ argument, name });
        }
      },
      "Program:exit"() {
        const reported = new Set();
        for (const { argument, name } of snapshots) {
          const fresh = snapshotFunctions(argument)
            .flatMap(results)
            .filter((result) => !reported.has(result) && freshKind(result) !== null);
          for (const result of fresh) {
            reported.add(result);
            context.report({
              node: result,
              messageId: "fresh",
              data: { argument: name, kind: freshKind(result) },
            });
          }
        }
      },
    };
  },
});
