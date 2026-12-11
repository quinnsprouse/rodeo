import { dirname, relative, resolve, sep } from "node:path";

import { defineRule } from "vite-plus/lint/plugins";

function modulePath(source, filename, root) {
  if (typeof source !== "string") return null;
  const [path] = source.split(/[?#]/);
  if (path.startsWith("@/")) return resolve(root, path.slice(2));
  if (path.startsWith(".")) return resolve(dirname(filename), path);
  return null;
}

export const featureBoundaries = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Keep feature internals private and shared modules independent of features.",
    },
    messages: {
      shared:
        "Shared code cannot import a feature. Compose it in src/routes or src/features, or pass the feature's data or UI into this module.",
      private:
        "Import from @/features/{{feature}}. Export the part other modules need from src/features/{{feature}}/index.ts and keep the rest private.",
      root: "Import a specific feature from @/features/<name>. Each feature owns its own public exports.",
    },
    schema: [],
  },
  create(context) {
    const root = resolve(context.cwd, "src");
    const filename = resolve(context.cwd, context.filename);
    const [layer, owner] = relative(root, filename).split(sep);
    if (layer === "..") return {};

    function check(node) {
      const source = node.source;
      const specifier =
        source?.type === "TemplateLiteral" && source.expressions.length === 0
          ? source.quasis[0].value.cooked
          : source?.value;
      const target = modulePath(specifier, filename, root);
      if (!target) return;
      const [directory, feature, internal] = relative(root, target).split(sep);
      if (directory !== "features") return;
      if (layer !== "routes" && layer !== "features") {
        context.report({ node: source, messageId: "shared" });
      } else if (!feature || feature === "index" || feature.startsWith("index.")) {
        context.report({ node: source, messageId: "root" });
      } else if (internal && !(layer === "features" && feature === owner)) {
        context.report({ node: source, messageId: "private", data: { feature } });
      }
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
});
