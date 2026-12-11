import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { probe, rulesHit } = ruleProbes();

describe("feature-boundaries", () => {
  const shared = ["components/ui", "components", "hooks", "config", "lib"].map((layer) =>
    probe('import { Cart } from "@/features/orders";', `src/${layer}/view.ts`),
  );
  const internals = [
    probe("export const load = () => import(`@/features/orders/total`);", "src/hooks/total.ts"),
    probe('export * from "@/features/orders/total";', "src/features/billing/index.ts"),
    probe('export { total } from "@/features/orders/total";', "src/components/ui/total.ts"),
    probe('export const load = () => import("@/features/orders/total");', "src/routes/index.tsx"),
    probe('import type { Line } from "../orders/line";', "src/features/billing/view.ts"),
    probe('import { total } from "@/features/cart/../orders/total";', "src/features/cart/view.ts"),
    probe('export * from "@/features";', "src/routes/index.tsx"),
    probe('export * from "@/features/orders";', "src/lib/cart.server.ts"),
  ];
  it.for([...shared, ...internals])("rejects $source in $file", (file) => {
    expect(rulesHit(file)).toEqual(["feature-boundaries"]);
  });

  const allowed = [
    probe('import { Orders } from "@/features/orders";', "src/routes/orders.tsx"),
    probe('import type { Order } from "@/features/orders";', "src/features/billing/view.ts"),
    probe('export * from "./cart";', "src/features/orders/index.ts"),
    probe('import { total } from "@/features/orders/total";', "src/features/orders/cart/view.ts"),
    probe('import { Button } from "@/components/ui/button";', "src/features/orders/cart.ts"),
    probe('import { Cart } from "@/features/cart";', "e2e/example.ts"),
  ];
  it.for(allowed)("allows $source in $file", (file) => {
    expect(rulesHit(file)).toEqual([]);
  });
});
