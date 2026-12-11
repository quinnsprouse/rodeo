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

## Deploy

Set `VITE_APP_URL` to the public origin before building.

- On Node, run `npm run build` then `PORT=8080 npm run start`. Use a proxy or CDN for HTML compression.
- On Vercel, import the repository. To hold production deployments until CI passes, require the GitHub `verify` check under Deployment Checks. Enable Web Analytics before setting `VITE_VERCEL_ANALYTICS=true`.
- For Cloudflare Workers, run `NITRO_PRESET=cloudflare_module npm run build`, test with `npx wrangler dev`, then run `npx wrangler deploy`.

## Working with agents

Start Claude Code or Codex in the project folder so it loads the hooks. Trust the project in Codex. If your client needs `CLAUDE.md`, use `@AGENTS.md` to load [AGENTS.md](AGENTS.md). Put local permissions in the ignored `.claude/settings.local.json`.

## License

[MIT](LICENSE)
