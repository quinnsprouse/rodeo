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

function importedName(specifier) {
  if (specifier.type !== "ImportSpecifier") return null;
  return specifier.imported.type === "Identifier"
    ? specifier.imported.name
    : specifier.imported.value;
}

function importsFromReact(definition, imported) {
  const declaration = definition.node.parent;
  return (
    definition.type === "ImportBinding" &&
    declaration?.source?.value === "react" &&
    declaration.importKind !== "type" &&
    importedName(definition.node) === imported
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
