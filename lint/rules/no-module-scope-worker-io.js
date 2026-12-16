import { matchesGlob, relative } from "node:path";

import { defineRule } from "vite-plus/lint/plugins";

import { runsOnImport } from "./ast.js";
import { definitionsOf, unwrap } from "./binding.js";

export const workerModules = ["src/server.ts", "src/start.ts", "src/**/*.server.ts"];

const restricted = new Set(["fetch", "setTimeout", "setInterval"]);

function globalCall(context, callee) {
  if (callee.type === "Identifier") {
    return restricted.has(callee.name) && definitionsOf(context, callee).length === 0;
  }
  if (callee.type !== "MemberExpression") return false;
  const object = unwrap(callee.object);
  const name = callee.computed ? callee.property.value : callee.property.name;
  return (
    object.type === "Identifier" &&
    object.name === "globalThis" &&
    restricted.has(name) &&
    definitionsOf(context, object).length === 0
  );
}

export const noModuleScopeWorkerIo = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Keep network requests and timers out of Worker startup." },
    messages: {
      startup:
        "Cloudflare Workers cannot call {{name}} while loading a module. Start this work inside a request handler or server function.",
    },
    schema: [],
  },
  create(context) {
    const file = relative(context.cwd, context.filename);
    if (!workerModules.some((pattern) => matchesGlob(file, pattern))) return {};
    return {
      CallExpression(node) {
        const callee = unwrap(node.callee);
        if (!globalCall(context, callee) || !runsOnImport(node)) return;
        context.report({
          node: callee,
          messageId: "startup",
          data: { name: context.sourceCode.getText(callee) },
        });
      },
    };
  },
});
