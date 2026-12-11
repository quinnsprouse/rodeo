import { calleeName } from "./ast.js";

const classFunctions = new Set(["cn", "cva", "clsx", "cx", "twMerge", "twJoin", "tv"]);

function splitOutsideBrackets(token) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (const [index, character] of [...token].entries()) {
    if (character === "[" || character === "(") depth += 1;
    if (character === "]" || character === ")") depth -= 1;
    if (character === ":" && depth === 0) {
      parts.push(token.slice(start, index));
      start = index + 1;
    }
  }
  return [...parts, token.slice(start)];
}

function parseToken(token, node) {
  const parts = splitOutsideBrackets(token);
  const utility = (parts.pop() ?? "").replaceAll("!", "");
  return { node, token, utility, variants: parts };
}

function isClassAttribute(node) {
  return (
    node.type === "JSXAttribute" &&
    node.name.type === "JSXIdentifier" &&
    (node.name.name === "className" || node.name.name === "class")
  );
}

function isClassCall(node) {
  return node.type === "CallExpression" && classFunctions.has(calleeName(node.callee));
}

function insideClassRoot(node) {
  for (let current = node.parent; current; current = current.parent) {
    if (isClassAttribute(current) || isClassCall(current)) return true;
  }
  return false;
}

function isClassText(node) {
  const { parent } = node;
  if (parent?.type === "BinaryExpression") return false;
  return !(parent?.type === "Property" && parent.key === node);
}

function classStrings(node, found = []) {
  if (node.type === "Literal" && typeof node.value === "string" && isClassText(node)) {
    found.push({ node, text: node.value });
  }
  if (node.type === "TemplateLiteral") {
    for (const quasi of node.quasis) found.push({ node, text: quasi.value.cooked ?? "" });
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent") continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === "string") classStrings(child, found);
    }
  }
  return found;
}

function tokensIn(root) {
  return classStrings(root).flatMap(({ node, text }) =>
    text
      .split(/\s+/)
      .filter(Boolean)
      .map((token) => parseToken(token, node)),
  );
}

export function classListVisitor(checkTokens) {
  return {
    JSXAttribute(node) {
      if (isClassAttribute(node) && !insideClassRoot(node)) checkTokens(tokensIn(node));
    },
    CallExpression(node) {
      if (isClassCall(node) && !insideClassRoot(node)) checkTokens(tokensIn(node));
    },
  };
}
