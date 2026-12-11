import { defineRule } from "vite-plus/lint/plugins";

const iconPack = "@hugeicons/core-free-icons";

export const noWholeIconPackImport = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Import icons by name, so the bundle holds only the icons a page draws.",
    },
    messages: {
      whole:
        "This loads every icon in {{pack}}, about 1 MB compressed, because the bundler cannot tell which ones a lookup by name will reach. Import each icon by name. For an icon chosen by data, list the ones the feature uses in a map, such as const icons = { home: Home01Icon, settings: Settings01Icon }, and look the name up there.",
    },
    schema: [],
  },
  create(context) {
    function report(node) {
      context.report({ node, messageId: "whole", data: { pack: iconPack } });
    }
    return {
      ImportDeclaration(node) {
        if (node.source.value !== iconPack || node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") report(specifier);
        }
      },
      ExportAllDeclaration(node) {
        if (node.source.value === iconPack && node.exportKind !== "type") report(node);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal" && node.source.value === iconPack) report(node);
      },
    };
  },
});
