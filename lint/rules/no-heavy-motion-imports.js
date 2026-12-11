import { defineRule } from "vite-plus/lint/plugins";

const react = "motion/react";
const entriesWithFullComponents = new Set(["motion/react-client", "motion/react-sync"]);
const fullAnimationEngine = { motion: ["animate"], [react]: ["animate", "useAnimate"] };
const everyName = "*";

function messageFor(source, name) {
  if (entriesWithFullComponents.has(source)) return "component";
  if (source !== react && source !== "motion") return null;
  if (name === everyName) return "namespace";
  if (source === react && name === "motion") return "component";
  if (source === react && name === "LazyMotion") return "provider";
  return fullAnimationEngine[source]?.includes(name) ? "animate" : null;
}

function exportedName(node) {
  return node.type === "Identifier" ? node.name : String(node.value);
}

function importedName(specifier) {
  if (specifier.type === "ImportNamespaceSpecifier") return everyName;
  if (specifier.type === "ImportDefaultSpecifier") return "default";
  return exportedName(specifier.imported);
}

export const noHeavyMotionImports = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Import the parts of Motion that load little: m components under MotionProvider, and the mini animate.",
    },
    messages: {
      root: "Import {{source}} in the layout or page that uses it. A static import in the root route loads the animation library on every page.",
      component:
        "motion components from {{source}} add about 36 KB gzipped to a first load. Wrap the pages that animate in MotionProvider from @/components/motion-provider, then import * as m from motion/react-m and write <m.div> with the same props. That is about 14 KB, the rest loads after the page hydrates, and the provider honors reduced motion.",
      provider:
        'Wrap the pages that animate in MotionProvider from @/components/motion-provider instead of LazyMotion. It loads Motion\'s features after the page hydrates, sets reducedMotion="user" so transform and layout animations stop for people who ask for less motion, and in development throws on a motion component that would load the full library. Pass features="layout", "drag", or "max" when a page uses them.',
      animate:
        '{{name}} from {{source}} is the full animation engine, about 28 KB gzipped. Import animate from motion/mini, or useAnimate from motion/react-mini: about 3 KB, run by the Web Animations API, and it takes type: spring with spring from motion. It animates CSS properties, so write transform: "translateX(8px)" instead of x: 8, and it plays for everyone, so skip it when usePrefersReducedMotion() from @/hooks/use-prefers-reduced-motion is true. If this file animates a motion value, a sequence, or an SVG path, add a file-scoped exception with its why to lint/exceptions.ts.',
      namespace:
        "Import each name this file uses from {{source}}. A namespace import hides which parts of Motion ship to the browser, and this rule checks them by name.",
    },
    schema: [],
  },
  create(context) {
    const root = /[/\\]src[/\\]routes[/\\]__root\.[jt]sx?$/.test(context.filename);
    const reported = new Set();
    function check(node, source, name) {
      if (root && (source === "glimm/react" || source === "@/components/motion-provider")) {
        if (reported.has(source)) return;
        reported.add(source);
        context.report({ node, messageId: "root", data: { source } });
        return;
      }
      const messageId = messageFor(source, name);
      if (messageId) context.report({ node, messageId, data: { source, name } });
    }
    return {
      ImportDeclaration(node) {
        if (node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.importKind === "type") continue;
          check(specifier, node.source.value, importedName(specifier));
        }
      },
      ExportNamedDeclaration(node) {
        if (!node.source || node.exportKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.exportKind !== "type")
            check(specifier, node.source.value, exportedName(specifier.local));
        }
      },
      ExportAllDeclaration(node) {
        if (node.exportKind !== "type") check(node, node.source.value, everyName);
      },
    };
  },
});
