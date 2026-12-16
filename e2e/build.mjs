import { createBuilder } from "vite-plus";

import { appOrigin } from "./environment.ts";

process.env.VITE_APP_URL = appOrigin;

const builder = await createBuilder({ mode: "e2e", logLevel: "error" });
await builder.buildApp();
