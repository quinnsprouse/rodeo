---
name: tla-ts
description: Check changes to protocols Rodeo already models, such as capture startup and shutdown. Use TLA-ts for a new race only when a regression test can't reliably force the order that causes it.
---

# Does this need a model?

If a model already covers the change, compare its steps with the code. Update it in place if the steps changed. Run `npm run check:models`.

Otherwise, start with a test. Say a canceled upload comes back when a retry finishes. Can you hold the response, cancel the upload, then let the response through? Write that Playwright test and stop there.

## When the order is hard to force

Two capture clients once checked for a lock. Neither saw one. A took it. B deleted A's lock as stale. Both started Chromium.

Before writing a model, explain what breaks, in what order, and why a test would have to get lucky. If you can't, stop here.

Try just those steps in `.scratch/race.tla.ts`. Split a read and a write if another process can slip between them. Export each step as a function and each invariant as a **zero-argument** boolean function.

Run `npm run check:models -- .scratch/race.tla.ts`. Trace each step of a failure back to the code. If a step is impossible, fix the model. Keep it in `models/` only if it fails before the fix, passes afterward, and catches something the test misses.

## Check capture

The [capture model](../../../models/capture-start.tla.ts) assumes two contenders and one SQLite writer. Run `npm run test:e2e -- e2e/capture-start.spec.ts` for the real [daemon](../../../scripts/capture-daemon.mjs) and [client](../../../scripts/capture.mjs).

Want to see what it catches? In a scratch copy, change `socket = daemon;` to `if (!socket) socket = daemon;`. Expect `servingDaemonIsPublished` to fail. A crashes. B starts but leaves clients pointing at A.

Use the repo command for [TLA-ts](https://www.tla-ts.com/llms.txt). Installing it locally can replace Rodeo's TypeScript compiler.
