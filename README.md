# Rodeo 🤠

[Live demo](https://userodeo.dev)

A React starter for working with coding agents. Built on Vite+, TanStack Start, React 19, and Tailwind v4, with shadcn/ui components on [UI SDK](https://ui-sdk.dev), which a browser agent can operate. Git hooks and CI run the same checks.

Requires Git 2.36 or newer, and the Node and npm versions `package.json` sets in `devEngines`.

## Quick start

```bash
npx degit quinnsprouse/rodeo my-app
cd my-app
git init --initial-branch=main
npm ci
npm run dev
```

Open the URL `npm run dev` prints.

Initialize Git before installation so Vite+ can install the hooks. If you install first, run `git init && npm run setup` afterward. Before the first push, install Chromium with `npm run test:e2e:install`.

## Customize

The starter carries Rodeo's identity in these places. Replace each one:

- `src/config/site.ts`: the name, the tagline, the default page title and description, and the `llms.txt` details and source links. Add an `author` to credit an X handle on shared links.
- `public/og-home.png`: the 2400×1260 image that shared links show. Set `image.version` in `site.ts` to the first 12 characters of the file's SHA-256, and describe the picture in `image.alt`.
- `public/favicon.ico`, `public/favicon.svg`, and `public/apple-touch-icon.png`.
- `package.json`: the `name`. Then run `npm install --package-lock-only` so the lockfile matches.
- `README.md`.
- The theme in `src/styles/app.css` and `scripts/lib/theme-classes.mjs`. To change fonts, add the licensed files to `scripts/fonts/sources/`, update `scripts/fonts/config.json`, then run `npm run fonts` with [uv](https://docs.astral.sh/uv/) and Chromium installed. Update `src/config/fonts.ts` with the resulting filenames. Repeat after adding new glyphs or font features.

### Remove the demo

The landing page and the philosophy page are a demo in `src/demo/` and `src/routes/(demo)/`. To start from a blank app, run `node scripts/remove-demo.mjs`, then `npm run check:push`. The push checks need Chromium, so run `npm run test:e2e:install` first if you have not.

The script checks for local changes it cannot preserve before it removes the sample routes, assets, tests, and this section. Commit your work first.

## Verification

Run `npm run check` during development and `npm run check:push` for a build and browser tests. CI also installs the staged template from scratch. See [package.json](package.json) for individual commands.

### Inspect and replay a screen

Use `scripts/capture / --targets` to find controls by role and name. Save a theme change, edit the UI, then replay the same steps at both widths.

```bash
scripts/capture / --viewport mobile,desktop --of 'button[aria-label^="Switch to"]' \
  --shot before --click 'role=button[name="Switch to dark theme"s]' \
  --expect 'role=button[name="Switch to light theme"s]' --save theme
scripts/capture --again theme
```

Choose actions that are safe to repeat. Each replay compares pixels, accessible content, focus, and element positions at each shot. Differences are advisory. Browser errors, ambiguous saved targets, and failed steps exit with status 1. Add `--json` for the full result.

To turn the explicit `--expect` into a Playwright assertion, run `scripts/capture --again theme --test switch-theme`. Review the draft in `.scratch/capture/tests/` or pass `--test e2e/switch-theme.spec.ts` to create a new test. Keep captures local. Files under `.scratch/capture/` can contain app data.

For a closer look, choose a view with `scripts/capture --help`.

- Add `--layout` to measure repeated rows inside `--of`. Use `--rows` and `--target` to select the rows and an element inside each. `--view all` draws guides, boxes, spacing, and a grid on separate copies. `--grid 4` sets a 4 CSS pixel interval.
- Use `--responsive 320:768` to check every width for text wrapping, clipping, and overflow. With `--of`, the scanner saves adjacent screenshots around a change.
- Use `--keyboard` to follow Tab stops and flag controls with no detected focus style. Use `--frames` to see motion after the last action. The sheet shows the requested times and the frames Chromium painted.
- Use `--inspect <selector>` for size, styles, and React source locations when available on the local dev server. Add `--diagnose` to check hydration, requests, layout shifts, and browser errors.

### Check a change

`npm run verify -- features theme` lists matching Playwright behaviors without a build. Use `npm run verify -- run theme` to exercise them on the built app, or replace `theme` with a file and line from the list. Omit the filter for the whole suite.

- `npm run verify -- explore --seed 1248 --steps 12` varies keyboard navigation, viewport and media preferences on each route, including dynamic routes with an `examplePath`. It also runs interactions explicitly tagged `@explore`. Replay a failure with the printed seed and step count.
- `npm run verify -- perf --save before` saves first-load measurements and full-page screenshots with reduced motion. Repeat with `--save after`, then run `npm run verify -- compare before after`. Timings and layout shift counts are single local observations. Repeat a surprising result. The existing asset budgets still apply.
- `run` and `explore` also accept `--save` to keep screenshots of open pages and traces for failures. Give `npm run verify -- review before after` runs in chronological order to find recurring failures, traces and rerun commands.

Each saved run gets a new directory under `.scratch/verify/`. Its build ID comes from the server and public files Playwright tested. For separate worktrees, copy the run directories into the same `.scratch/verify/` before comparing. Keep these local since traces and images can contain app data.

### Compare agent trials

Give each agent the same task and keep the acceptance tests fixed. Save each result with `npm run verify -- run theme --save trialA`, optionally recording observed effort with `--minutes`, `--tokens`, `--calls` for tool calls, and `--interventions`. Repeat with another name. `npm run verify -- evaluate trialA trialB` checks that test sources, selected behaviors and exploration settings match, then shuffles the scorecards and their screenshots. Review them before opening `key.json`. Scores describe those runs only.

## Deploy

Set `VITE_APP_URL` to the public origin before building.

- On Node, run `npm run build` then `PORT=8080 npm run start`. Use a proxy or CDN for HTML compression.
- On Vercel, import the repository. To hold production deployments until CI passes, require the GitHub `verify` check under Deployment Checks. Enable Web Analytics before setting `VITE_VERCEL_ANALYTICS=true`.
- For Cloudflare Workers, run `NITRO_PRESET=cloudflare_module npm run build`, test with `npx wrangler dev`, then run `npx wrangler deploy`.

## Working with agents

Start Claude Code or Codex in the project folder so it loads the hooks. Trust the project in Codex. If your client needs `CLAUDE.md`, use `@AGENTS.md` to load [AGENTS.md](AGENTS.md). Put local permissions in the ignored `.claude/settings.local.json`.

## License

[MIT](LICENSE)
