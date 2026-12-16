import * as z from "zod/mini";

function blankToUndefined(value: unknown) {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

const origin = z.pipe(
  z.url({ protocol: /^https?$/ }),
  z.transform((url) => new URL(url).origin),
);

export const publicEnvironment = {
  VITE_APP_URL: z.pipe(z.transform(blankToUndefined), z.optional(origin)),
} satisfies Record<`VITE_${string}`, unknown>;
