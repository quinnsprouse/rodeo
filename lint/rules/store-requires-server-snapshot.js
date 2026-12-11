import { relative } from "node:path";

import { defineRule } from "vite-plus/lint/plugins";

import { isReactCall, unwrap } from "./binding.js";

export const storeRequiresServerSnapshot = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Provide a server snapshot for stores that React renders on the server." },
    messages: {
      missing:
        "React cannot render this store on the server. Pass a third function to useSyncExternalStore that returns the same initial value on the server and during hydration. Read browser state only in the client snapshot, as in src/hooks/use-prefers-reduced-motion.ts.",
    },
    schema: [],
  },
  create(context) {
    const path = relative(context.cwd, context.filename);
    if (!/^src[/\\]/.test(path) || /\.client\.[jt]sx?$/.test(path)) return {};
    return {
      CallExpression(node) {
        if (!isReactCall(context, node.callee, "useSyncExternalStore")) return;
        const args = node.arguments;
        if (args.some((arg) => arg.type === "SpreadElement")) return;
        const server = args[2] && unwrap(args[2]);
        if (
          !server ||
          (server.type === "Identifier" && server.name === "undefined") ||
          (server.type === "UnaryExpression" && server.operator === "void") ||
          (server.type === "Literal" && server.value === null)
        ) {
          context.report({ node, messageId: "missing" });
        }
      },
    };
  },
});
