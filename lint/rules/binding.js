import { namedImport } from "./ast.js";

export function definitionsOf(context, identifier) {
  const reference = context.sourceCode
    .getScope(identifier)
    .references.find((candidate) => candidate.identifier === identifier);
  return reference?.resolved?.defs ?? [];
}

const wrappers = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "ParenthesizedExpression",
]);
export const maxTraceDepth = 6;

export function unwrap(node) {
  return wrappers.has(node.type) ? unwrap(node.expression) : node;
}

function importsFromReact(definition, imported) {
  const declaration = definition.node.parent;
  return (
    definition.type === "ImportBinding" &&
    declaration?.source?.value === "react" &&
    declaration.importKind !== "type" &&
    namedImport(definition.node) === imported
  );
}

export function isReactCall(context, callee, name) {
  if (callee.type === "Identifier") {
    return definitionsOf(context, callee).some((definition) => importsFromReact(definition, name));
  }
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    callee.property.type === "Identifier" &&
    callee.property.name === name &&
    definitionsOf(context, callee.object).some((definition) => importsFromReact(definition, null))
  );
}
