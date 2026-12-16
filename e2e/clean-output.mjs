import { rmSync } from "node:fs";

import { workerOutput } from "#tooling/project";

rmSync(workerOutput, { recursive: true, force: true });
