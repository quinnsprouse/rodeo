import { defineEnv } from "void/env";

import { publicEnvironment } from "./src/config/public-env.ts";

export const env = defineEnv(publicEnvironment);
