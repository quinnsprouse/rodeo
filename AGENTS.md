Agent-ready starter: Vite+, TanStack Start, React 19, shadcn/ui on UI SDK, Tailwind v4, and Nitro.

## Commands

- `npm run check` runs the fast checks. Run it while you work.
- The hooks check each edit only in a session that started in this folder. In a session that started anywhere else, run `npm run check` after each change, and tell me to reopen the agent here.
- `npm run check:push` adds the build, the dead-code check, and Playwright.
- `scripts/capture /route` screenshots a page and prints the browser's errors. Use it to see a change instead of writing a browser script. `--help` lists the options.

## Rules

- **Lint, the hooks, and the tests enforce the rules, and each error names its fix.** Fix the cause it names.
- **Keep feature code in `src/features/<name>/`.** Routes and other features use its public exports from `index.ts`. Shared code stays independent of features.
- **UI work follows `GUI.md`.**
- **Show UI work.** After a change a user can see, run `scripts/capture` and show the result. If you could not capture it, say so.
- **Plans, notes, and generated output go in `.scratch/`.**

## What you need from me

- End every turn where you're blocked on me, or where the next step needs me, with a short "**What I need from you**" section. Number the items, one concrete action each: exactly what to do, where (which site, app, file, or person), and what to send back. For example, "In Vercel, add `VITE_APP_URL` under **Environment Variables**, redeploy, and send me the deployment URL", not "I need the production config".
- If there are several, put the quickest or most blocking one first, and say what you'll get on with in the meantime.
- If you don't need anything from me, say "Nothing needed from you right now" so I don't have to ask.
- Never bury a request for me in the middle of a long update.

## Guides

Open one when the task touches it:

- [TanStack Start](docs/agents/TANSTACK_START.md): loaders, server functions, and the document head.
- [React](docs/agents/REACT_PATTERNS.md): effects and state.
- [UI and motion](docs/agents/UI_MOTION.md): UI SDK components, browser agents, fonts, and animation.
- [Testing](docs/agents/TESTING.md): which test to write, and the traps in browser tests.
- [Lint rules](docs/agents/LINT_RULES.md): how to add a rule.
- [Vite+](docs/agents/VITE_PLUS.md): the `vp` toolchain and its traps.
- [Deploy](docs/agents/DEPLOY.md): Node, Vercel, and Cloudflare Workers.
