import { createHmac } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import { env } from "void/env";

const slowUpstream = 800;

export async function signForVisitor(visitor: string) {
  await delay(slowUpstream);
  const signature = createHmac("sha256", env.JOURNEY_SECRET).update(visitor).digest("hex");
  return { visitor, signature: signature.slice(0, 12) };
}
