import { defineRule } from "vite-plus/lint/plugins";

import { calleeName, isFunction } from "./ast.js";
import { definitionsOf, isReactCall, maxTraceDepth, unwrap } from "./binding.js";

const freshInstanceMethods = new Set([
  "map",
  "filter",
  "flat",
  "flatMap",
  "toSorted",
  "toReversed",
  "toSpliced",
  "with",
  "keys",
  "values",
  "entries",
]);
const freshStaticCalls = new Set([
  "Object.fromEntries",
  "Object.entries",
  "Object.keys",
  "Object.values",
  "Array.from",
  "Array.of",
  "JSON.parse",
  "structuredClone",
]);
const snapshotArguments = [
  { index: 1, name: "getSnapshot" },
  { index: 2, name: "getServerSnapshot" },
];

function qualifiedName(callee) {
  if (callee.type === "Identifier") return callee.name;
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    callee.property.type === "Identifier"
  ) {
    return `${callee.object.name}.${callee.property.name}`;
  }
  return null;
}

function isFreshCall(node) {
  const name = qualifiedName(node.callee);
  if (name === "Object.assign") {
    const [target] = node.arguments;
    return target !== undefined && freshKind(target) !== null;
  }
  if (freshStaticCalls.has(name)) return true;
  return (
    node.callee.type === "MemberExpression" && freshInstanceMethods.has(calleeName(node.callee))
  );
}

function freshKind(expression) {
  const node = unwrap(expression);
  if (node.type === "ObjectExpression") return "object";
  if (node.type === "ArrayExpression") return "array";
  if (node.type === "NewExpression") return "object";
  if (node.type === "CallExpression" && isFreshCall(node)) return "value";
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

function propertyValues(object, name) {
  return object.properties
    .filter((property) => property.type === "Property" && propertyName(property) === name)
    .map((property) => property.value);
}

function isUseStateCall(context, node) {
  return node?.type === "CallExpression" && isReactCall(context, node.callee, "useState");
}

function createTracer(context) {
  function stateValues(initial, depth) {
    const factories = functionsFrom(initial, depth);
    return factories.length > 0 ? factories.flatMap(results) : [initial];
  }

  function boundValues(identifier, depth) {
    return definitionsOf(context, identifier).flatMap(({ type, name, node }) => {
      if (type === "FunctionName") return [node];
      if (type !== "Variable" || !node.init) return [];
      if (node.id === name) return [node.init];
      const [initial] = isUseStateCall(context, node.init) ? node.init.arguments : [];
      const holdsState = node.id.type === "ArrayPattern" && node.id.elements[0] === name;
      return holdsState && initial ? stateValues(initial, depth) : [];
    });
  }

  function objectsFrom(expression, depth) {
    if (depth > maxTraceDepth) return [];
    const node = unwrap(expression);
    if (node.type === "ObjectExpression") return [node];
    if (node.type === "Identifier") {
      return boundValues(node, depth).flatMap((value) => objectsFrom(value, depth + 1));
    }
    if (node.type === "CallExpression") {
      return functionsFrom(node.callee, depth + 1)
        .flatMap(results)
        .flatMap((value) => objectsFrom(value, depth + 1));
    }
    return [];
  }

  function functionsFrom(expression, depth = 0) {
    if (depth > maxTraceDepth) return [];
    const node = unwrap(expression);
    if (isFunction(node)) return [node];
    if (node.type === "Identifier") {
      return boundValues(node, depth).flatMap((value) => functionsFrom(value, depth + 1));
    }
    if (node.type === "MemberExpression" && !node.computed && node.property.type === "Identifier") {
      return objectsFrom(node.object, depth + 1)
        .flatMap((object) => propertyValues(object, node.property.name))
        .flatMap((value) => functionsFrom(value, depth + 1));
    }
    return [];
  }

  return functionsFrom;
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
    const snapshotFunctions = createTracer(context);
    const reported = new Set();

    return {
      CallExpression(node) {
        if (!isReactCall(context, node.callee, "useSyncExternalStore")) return;
        for (const { index, name } of snapshotArguments) {
          const argument = node.arguments[index];
          if (!argument || argument.type === "SpreadElement") continue;
          for (const result of snapshotFunctions(argument).flatMap(results)) {
            const kind = freshKind(result);
            if (kind === null || reported.has(result)) continue;
            reported.add(result);
            context.report({ node: result, messageId: "fresh", data: { argument: name, kind } });
          }
        }
      },
    };
  },
});
