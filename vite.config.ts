import { defineConfig, lazyPlugins } from "vite-plus";

import { buildDirectories } from "#tooling/project";
import { tasks } from "#tooling/tasks";

import { lintConfig } from "./lint/config";

const appStylesheet = "./src/styles/app.css";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    port: 3000,
  },
  preview: {
    host: process.env.HOST ?? "127.0.0.1",
    port: Number(process.env.PORT ?? 3000),
    strictPort: true,
  },
  staged: {
    "*": "vp check --fix",
  },
  run: {
    tasks,
  },

  fmt: {
    tabWidth: 2,
    semi: true,
    printWidth: 100,
    singleQuote: false,
    endOfLine: "lf",
    trailingComma: "all",
    sortImports: {},
    sortTailwindcss: {
      stylesheet: appStylesheet,
      attributes: ["class", "className"],
      functions: ["clsx", "cn", "cva", "tw"],
    },
    sortPackageJson: true,
    ignorePatterns: [
      "package-lock.json",
      "routeTree.gen.ts",
      "cn-tables.ts",
      ...buildDirectories.map((directory) => directory + "/"),
      ".void-wrangler.jsonc",
      "void.lock.json",
      ".tanstack/",
      ".tanstack-start/",
    ],
  },

  lint: lintConfig,

  // why: vp lint and vp fmt load this file on every run only to read their own blocks. Importing
  // the plugins there adds over a second to each agent edit, so they load only when Vite runs.
  // lazyPlugins returns undefined on those runs, which exactOptionalPropertyTypes rejects.
  plugins:
    lazyPlugins(async () => {
      const [
        { default: babel },
        { default: tailwindcss },
        { tanstackStart },
        { default: react, reactCompilerPreset },
        { cn: cnTables },
        { voidPlugin },
      ] = await Promise.all([
        import("@rolldown/plugin-babel"),
        import("@tailwindcss/vite"),
        import("@tanstack/react-start/plugin/vite"),
        import("@vitejs/plugin-react"),
        import("cn/vite"),
        import("void"),
      ]);

      return [
        voidPlugin(),
        tanstackStart({ importProtection: { behavior: "error" } }),
        react(),
        babel({ presets: [reactCompilerPreset()] }),
        tailwindcss(),
        cnTables({
          content: ["src/**/*.{ts,tsx}"],
          out: "src/lib/cn-tables.ts",
          css: appStylesheet,
        }),
      ];
    }) ?? [],
});
