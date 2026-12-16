export function isFunction(node) {
  return (
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "ArrowFunctionExpression"
  );
}

export function enclosingFunction(node) {
  let current = node.parent;
  while (current) {
    if (isFunction(current)) return current;
    current = current.parent;
  }
  return null;
}

export function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier"
  ) {
    return callee.property.name;
  }
  return null;
}

export function keyName(key) {
  if (key.type === "Identifier") return key.name;
  return key.type === "Literal" ? key.value : null;
}

export function namedImport(specifier) {
  return specifier.type === "ImportSpecifier" ? keyName(specifier.imported) : null;
}

function isImmediatelyInvoked(fn) {
  return fn.parent?.type === "CallExpression" && fn.parent.callee === fn;
}

function runsLater(node, child) {
  if (isFunction(node)) return !isImmediatelyInvoked(node);
  return node.type === "PropertyDefinition" && !node.static && node.value === child;
}

export function runsOnImport(node, skipsBranch) {
  for (
    let child = node, current = node.parent;
    current;
    child = current, current = current.parent
  ) {
    if (runsLater(current, child) || skipsBranch?.(current, child)) return false;
  }
  return true;
}
