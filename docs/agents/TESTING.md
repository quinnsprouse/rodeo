# Testing

Test what a user can observe, end to end.

**Pick the test:**

- For a page or a user journey, write a Playwright test in `e2e/` with the `page` fixture.
- For a server function or HTTP behavior such as a status code, a header, or CSRF, use the `request` fixture. It calls the built server without a browser, as `e2e/security.spec.ts` does.
- For a lint rule, the lint config, or a hook, write a guardrail test in `lint/` or `.agents/hooks/` that runs the real binary.

**Write browser tests this way:**

- Run `npm run test:e2e:install` once. `npm run test:e2e` builds with `--mode e2e`, then tests the built server. To run a second copy at the same time, set `E2E_PORT`.
- A spec named `demo-*.spec.ts` runs only while the demo exists. Every other spec has to pass twice: with the demo, where `/` is the landing page, and on the blank starter, where `/` is `StarterHome`.
- Select elements by role or text.
- A page hydrates a moment after `goto` returns, and a click, a key press, or a `fill` before then is lost. Wrap the first action in `expect(async () => { ... }).toPass()` together with the assertion that shows it worked.
- A Motion animation never finishes under `page.clock`. The entering element stays at its `initial` values, and the leaving one stays in the page. With the clock installed, assert the state that changed, such as an attribute or the text. Test the motion itself in a test that leaves the clock alone.
- To reach an error that a browser API controls, stub the API with `page.addInitScript` before you load the page.
- To test a streamed skeleton, set a desktop browser `userAgent` on the test. TanStack Router holds a bot's response until the data is ready, and headless Chromium's default user agent counts as a bot. Assert the skeleton through its `label` text, which is in the page while the data loads and gone after.
- `e2e/pages.spec.ts` and `e2e/page-assets.spec.ts` visit each static page and the `staticData.page.examplePath` of each parameterized page, including unlisted pages. A URL that resolves to a different route fails the checks. Fix an axe violation instead of turning the rule off. When a page's first view needs more JavaScript than the shared budget, give that page its own budget and the reason in `pagesWithALargerBudget`.
- A server stack trace in a passing run is a bug. The one exception is `Error: aborted` with `ECONNRESET`, which TanStack Start logs when the browser leaves a page before the response starts.

**See your change.** `scripts/capture /route` screenshots a page and prints the PNG's path and the browser's errors, and `--help` lists the options. Its waits are simulated, so a capture takes a fraction of a second. The post-edit hook starts its browser and dev server after the first edit under `src/`. They stop after 20 idle minutes, or with `scripts/capture --stop`. A capture is for looking. For behavior that must keep working, write a Playwright test.

**Keep guardrail tests fast.** Name a guardrail test `*.repo.test.ts` when it reads the repository as it stands. The Stop hook runs those after every turn that changes files, so keep each to milliseconds. It runs every other guardrail test only after tooling changes, and `toolingPaths` in `scripts/lib/project.mjs` lists the tooling. If a tool test reads an app file, add the file there. Start one process for many cases when they can share a run, as `lint/policy.test.ts` does. Test a hook by calling its handler in process.

**The check:** change the internals without changing what a user sees. If the test fails, it tested the implementation.

`npm run test:template` runs the whole starter from a clean copy of the staged files: with the demo, without it, and with the example feature in `scripts/example-feature/`. Stage your changes before you run it.
