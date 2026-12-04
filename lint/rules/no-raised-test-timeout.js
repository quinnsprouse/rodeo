import { defineRule } from "vite-plus/lint/plugins";

const testApis = new Set(["expect", "test", "testInfo"]);

function rootName(node) {
  let current = node;
  while (current.type === "MemberExpression" || current.type === "CallExpression") {
    current = current.type === "MemberExpression" ? current.object : current.callee;
  }
  return current.type === "Identifier" ? current.name : null;
}

function keyName(key) {
  if (key.type === "Identifier") return key.name;
  return key.type === "Literal" ? key.value : null;
}

function namesTimeout(property) {
  return property.type === "Property" && !property.computed && keyName(property.key) === "timeout";
}

function isArgumentOfAnotherApi(options) {
  const call = options.parent;
  return (
    call.type === "CallExpression" &&
    call.arguments.includes(options) &&
    !testApis.has(rootName(call.callee))
  );
}

function setsTestTimeout(callee) {
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier" &&
    callee.property.name === "setTimeout" &&
    testApis.has(rootName(callee.object))
  );
}

export const noRaisedTestTimeout = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep Playwright's default timeouts in browser tests; a raised one hides a wait the test has not named.",
    },
    messages: {
      raised:
        "Leave Playwright's default timeout. A raised timeout passes a slow page instead of naming what the test waits for. Wait on what the page shows when it is ready: a role, text, or expect.poll on the state. If the page takes longer by design, add a file-scoped exception with its why to lint/exceptions.ts.",
    },
    schema: [],
  },
  create(context) {
    return {
      ObjectExpression(node) {
        const timeout = node.properties.find(namesTimeout);
        if (timeout && !isArgumentOfAnotherApi(node)) {
          context.report({ node: timeout, messageId: "raised" });
        }
      },
      CallExpression(node) {
        if (setsTestTimeout(node.callee)) context.report({ node, messageId: "raised" });
      },
    };
  },
});
