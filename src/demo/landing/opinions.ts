import type { ComponentType } from "react";

import type { StickerProps } from "@/components/stickers/frame";
import { CommentSticker } from "@/demo/stickers/swap";
import {
  BrowserTestsSticker,
  DesignSystemSticker,
  LintRulesSticker,
  OneWaySticker,
  ShortDocsSticker,
} from "@/demo/stickers/topics";

export interface Opinion {
  title: string;
  reason: string;
  wrote: { before?: string; flagged: string; after?: string };
  reply: string;
  Sticker: ComponentType<StickerProps>;
}

export const opinions: Opinion[] = [
  {
    title: "No code comments",
    reason:
      "Most comments repeat what the code already says. Each one costs tokens to read, and agents copy what they see.",
    wrote: { flagged: "// Get the current user" },
    reply:
      "Comments are not allowed. Make the code say it: a clearer name, a smaller function, a type, or a test.",
    Sticker: CommentSticker,
  },
  {
    title: "Browser tests, not unit tests",
    reason:
      "Agents often write unit tests that break when the copy changes. A broken browser test usually means a person would hit the bug too.",
    wrote: { before: "import { expect, test } from ", flagged: '"vitest"', after: ";" },
    reply: "App code has no unit tests. Test the behavior end to end in e2e/ with Playwright.",
    Sticker: BrowserTestsSticker,
  },
  {
    title: "Lint rules stay on",
    reason:
      "The easy way past a rule is to switch it off, and then the problem hides. Exceptions live in one file, each with a reason.",
    wrote: { flagged: "// oxlint-disable-next-line no-explicit-any" },
    reply: "Fix the code, or add a file-scoped exception with a why: to lint/exceptions.ts.",
    Sticker: LintRulesSticker,
  },
  {
    title: "Docs stay short",
    reason:
      "Docs crowd out the task, and agents believe them after they go stale. Rodeo has one short AGENTS.md, and the checks cover the rest.",
    wrote: { before: "Write ", flagged: "docs/pricing-plan.md" },
    reply:
      "Put plans and notes in .scratch/. Add durable rules as types, lint diagnostics or tests.",
    Sticker: ShortDocsSticker,
  },
  {
    title: "One design system",
    reason:
      "Left alone, an agent adds a new gray or a 13px font whenever it needs one, and each screen drifts a little further.",
    wrote: { before: '<p className="', flagged: "text-[13px]", after: '">' },
    reply: '"text-[13px]" hardcodes an off-token value. Use a theme token or scale value instead.',
    Sticker: DesignSystemSticker,
  },
  {
    title: "Code flows one way",
    reason:
      "Routes import components, components import hooks, and hooks import lib. A change can't break the code beneath it.",
    wrote: {
      before: "import { Button } from ",
      flagged: '"@/components/ui/button"',
      after: ";",
    },
    reply:
      "Hooks sit below components and cannot import them. Move the shared code into src/hooks or src/lib.",
    Sticker: OneWaySticker,
  },
];
