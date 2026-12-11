import { describe, expect, it } from "vite-plus/test";

import { ruleProbes } from "./harness";

const { probe, lint } = ruleProbes();

function messageIds(target: Parameters<typeof lint>[0]) {
  return lint(target).map(({ rule, message }) => {
    expect(rule).toBe("submit-requires-agent-confirm");
    if (message.includes("empty")) return "blank";
    if (message.includes("spread after")) return "overridden";
    if (message.includes("cannot exempt")) return "destructiveMayPress";
    return "unmarked";
  });
}

describe("submit-requires-agent-confirm", () => {
  const unmarked = probe(`
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
export function Forms({ send, remove, ...rest }: { send: () => void; remove: () => void } & ComponentProps<"button">) {
  return (
    <form action={send}>
      <Button type="submit">Send feedback</Button>
      <Button type={"submit"} disabled>Pay</Button>
      <Button variant="destructive" onClick={remove}>Delete account</Button>
      <Button type="submit" {...rest}>Send</Button>
      <Button {...{ type: "submit" }}>Send</Button>
      <button type="submit" agentMayPress="Only searches">Search</button>
    </form>
  );
}`);
  it("reports a submit or destructive button an agent could press alone, even beside a spread", () => {
    expect(messageIds(unmarked)).toEqual(Array(6).fill("unmarked"));
  });

  const blank = probe(`
import { Button } from "@/components/ui/button";
export function Forms() {
  return (
    <form>
      <Button type="submit" data-agent-confirm="">Send</Button>
      <Button type="submit" data-agent-confirm="   ">Send</Button>
      <Button type="submit" data-agent-confirm={undefined}>Send</Button>
      <Button type="submit" data-agent-confirm={null}>Send</Button>
      <Button type="submit" data-agent-confirm={\`  \`}>Send</Button>
      <Button type="submit" data-agent-confirm>Send</Button>
      <Button variant="destructive" data-agent-confirm="Deletes it" data-agent-confirm="">Delete</Button>
      <Button type="submit" agentMayPress="">Search</Button>
      <Button type="submit" {...{ "data-agent-confirm": undefined }}>Send</Button>
    </form>
  );
}`);
  it("reports a missing, blank, or undefined confirmation", () => {
    expect(messageIds(blank)).toEqual(Array(9).fill("blank"));
  });

  const overridden = probe(`
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
export function Forms(rest: ComponentProps<typeof Button>) {
  return (
    <form>
      <Button type="submit" data-agent-confirm="Sends it" {...rest}>Send</Button>
      <Button variant="destructive" data-agent-confirm="Deletes it" {...rest}>Delete</Button>
      <Button type="submit" agentMayPress="Only searches the docs" {...rest}>Search</Button>
      <Button variant="destructive" agentMayPress="Undo restores it">Delete</Button>
    </form>
  );
}`);
  it("reports a mark a later spread can replace, and a destructive press marked safe", () => {
    expect(messageIds(overridden)).toEqual([
      "overridden",
      "overridden",
      "overridden",
      "destructiveMayPress",
    ]);
  });

  const marked = probe(`
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
export function Forms({ send, name, ...rest }: { send: () => void; name: string } & ComponentProps<typeof Button>) {
  return (
    <form action={send}>
      <Button type="submit" data-agent-confirm="Sends your message to the team">Send feedback</Button>
      <Button variant="destructive" data-agent-confirm={\`Deletes \${name}\`}>Delete</Button>
      <Button {...rest} type="submit" data-agent-confirm="Records this visit">Save</Button>
      <Button type="submit" agentMayPress="Only searches the docs">Search</Button>
      <Button type="submit" {...{ "data-agent-confirm": "Sends it" }}>Send</Button>
      <Button type="button" variant="outline">Cancel</Button>
      <Button {...rest} />
    </form>
  );
}`);
  it("allows a nonempty mark after every spread, a submit marked safe with a reason, and a plain button", () => {
    expect(messageIds(marked)).toEqual([]);
  });
});
