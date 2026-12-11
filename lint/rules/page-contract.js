import { defineRule } from "vite-plus/lint/plugins";

import { calleeName } from "./ast.js";

function field(object, key) {
  if (object?.type !== "ObjectExpression") return undefined;
  return object.properties.findLast(
    (property) =>
      property.type === "Property" &&
      !property.computed &&
      (property.key.name ?? property.key.value) === key,
  )?.value;
}

function concretePath(path) {
  if (typeof path !== "string" || !path.startsWith("/") || /[?$#\\]/.test(path)) return false;
  const origin = "https://example.org";
  const url = URL.parse(path, origin);
  return url?.origin === origin && url.pathname === path;
}

export const pageContract = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Give every page metadata and a URL the browser checks can visit." },
    messages: {
      missing:
        "Declare staticData: { page: { title, description, listed: true } } beside component. Use listed: false to omit the page from the sitemap and llms.txt. A pathless layout needs no page.",
      example:
        'This page takes parameters. Set listed: false and give staticData.page an examplePath such as "/products/demo" that the test server can render. Spread shared metadata into that object. Playwright checks the example for accessibility, metadata and asset sizes.',
      static: "Remove examplePath. Playwright already visits the exact URL of this static page.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const factory = node.callee;
        if (factory.type !== "CallExpression" || calleeName(factory.callee) !== "createFileRoute")
          return;
        const id = factory.arguments[0]?.value;
        const options = node.arguments[0];
        if (
          typeof id !== "string" ||
          !field(options, "component") ||
          id.split("/").at(-1).startsWith("_")
        )
          return;
        const page = field(field(options, "staticData"), "page");
        if (!page) {
          context.report({ node: options, messageId: "missing" });
          return;
        }
        const example = field(page, "examplePath");
        if (id.includes("$")) {
          if (!concretePath(example?.value) || field(page, "listed")?.value !== false) {
            context.report({ node: page, messageId: "example" });
          }
        } else if (example) {
          context.report({ node: example, messageId: "static" });
        }
      },
    };
  },
});
