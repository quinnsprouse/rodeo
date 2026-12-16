import { defineConfig } from "void/config";

export default defineConfig({
  target: "cloudflare",
  cloudflare: { main: "./src/server.ts" },
  worker: { compatibility_date: "2026-12-08", compatibility_flags: ["nodejs_compat"] },
  inference: { build: "npm run build" },
});
