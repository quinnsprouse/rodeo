import { defineRule } from "vite-plus/lint/plugins";

import { calleeName, enclosingFunction } from "./ast.js";
import { definitionsOf, isReactCall, maxTraceDepth, unwrap } from "./binding.js";

function isHookCall(node) {
  return /^use[A-Z0-9]/.test(calleeName(node.callee) ?? "");
}

function renderInitializers(context, identifier, render) {
  return definitionsOf(context, identifier)
    .map(({ type, name, node }) => type === "Variable" && node.id === name && node)
    .filter(
      (declarator) => declarator && declarator.init && enclosingFunction(declarator) === render,
    )
    .map((declarator) => declarator.init);
}

function createdInRender(context, expression, render, depth = 0) {
  if (depth > maxTraceDepth) return false;
  const node = unwrap(expression);
  const created = (child) => createdInRender(context, child, render, depth + 1);
  switch (node.type) {
    case "NewExpression":
    case "ImportExpression":
      return true;
    case "CallExpression":
      return !isHookCall(node);
    case "ConditionalExpression":
      return created(node.consequent) || created(node.alternate);
    case "LogicalExpression":
      return created(node.left) || created(node.right);
    case "Identifier":
      return renderInitializers(context, node, render).some(created);
    default:
      return false;
  }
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
    return {
      CallExpression(node) {
        const [argument] = node.arguments;
        if (!argument || argument.type === "SpreadElement") return;
        if (!isReactCall(context, node.callee, "use")) return;
        if (createdInRender(context, argument, enclosingFunction(node))) {
          context.report({ node: argument, messageId: "created" });
        }
      },
    };
  },
});
