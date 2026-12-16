import { defineEnv } from "void/env";
import * as z from "zod/mini";

import { publicEnvironment } from "./src/config/public-env.ts";

export const env = defineEnv({
  ...publicEnvironment,
  JOURNEY_SECRET: z.string().check(z.minLength(16)),
});
