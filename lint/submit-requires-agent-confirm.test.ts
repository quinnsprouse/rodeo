import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";
import type { RodeoRuleName } from "./rodeo-rules";

const { probe, rulesHit } = ruleProbes();

describe("submit-requires-agent-confirm", () => {
  const unmarked = probe(`
import { Button } from "@/components/ui/button";
export function Forms({ send, remove }: { send: () => void; remove: () => void }) {
  return (
    <form action={send}>
      <Button type="submit">Send feedback</Button>
      <Button type={"submit"} disabled>Pay</Button>
      <Button variant="destructive" onClick={remove}>Delete account</Button>
    </form>
  );
}`);
  it("reports a submit and a destructive button an agent could press alone", () => {
    expect(rulesHit(unmarked)).toEqual(
      Array<RodeoRuleName>(3).fill("submit-requires-agent-confirm"),
    );
  });

  const marked = probe(`
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
export function Forms({ send, ...rest }: { send: () => void } & ComponentProps<typeof Button>) {
  return (
    <form action={send}>
      <Button type="submit" data-agent-confirm="Sends your message to the team">Send feedback</Button>
      <Button variant="destructive" data-agent-confirm="Deletes your account">Delete account</Button>
      <Button type="button" variant="outline">Cancel</Button>
      <Button type="submit" {...rest} />
    </form>
  );
}`);
  it("allows a marked control, a plain button, and props it cannot see through a spread", () => {
    expect(rulesHit(marked)).toEqual([]);
  });
});
