import * as z from "zod/mini";

import { publicEnvironment } from "@/config/public-env";

export const clientEnv = z.object(publicEnvironment).parse(import.meta.env);
