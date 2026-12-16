# Rodeo 🤠

[Live demo](https://userodeo.dev)

A React starter for building on Cloudflare Workers with coding agents. [Void](https://void.cloud/) runs TanStack Start in the Workers runtime through Vite+. The UI uses React 19, Tailwind v4, and shadcn/ui components on [UI SDK](https://ui-sdk.dev), which a browser agent can operate. Git hooks and CI run the same checks.

Use Git 2.36 or newer, Node 24.22 or newer within the 24.x line, and an npm version supported by `devEngines` in [package.json](package.json). Local development and tests work without a Cloudflare account.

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

Run `npm run check` during development and `npm run check:push` for a build and browser tests. CI also installs the staged template from scratch. [Outtrue](https://github.com/jakubkrehel/outtrue) checks the UI kit, accessibility, layout, and motion. [The lint policy](lint/design-system.ts) records which rules run and why others are off.

Playwright runs against a local build of the Worker. Keep test-only values in [e2e/worker.env](e2e/worker.env). The first-load checks measure the Brotli size of the scripts and styles Chromium requests. Cloudflare handles compression at the edge.

## Deploy to Cloudflare Workers

Choose a unique Worker name in [package.json](package.json) before your first deploy. Override it with `cloudflare.name` in [void.config.ts](void.config.ts) if the Worker and package names differ. Set `VITE_APP_URL` to the public origin in your build environment so metadata, the sitemap, and Markdown links point to your site.

```sh
export VITE_APP_URL=https://example.com
npm run build
npm run preview
```

Stop preview when you're done. Run `npx void connect --platform cloudflare` to select your account, then `npm run deploy` to build and publish. Commit [void.config.ts](void.config.ts) and `void.lock.json` when Void creates it. See [Void's Cloudflare guide](https://void.cloud/integrations/cloudflare) for CI credentials and resource provisioning.

Keep local values in one ignored `.env` file. If you have a `.env.local` or `.dev.vars` file, copy only the values your app needs into `.env` and move the old file outside the project. Run `npx void env check` to validate the result.

Declare public `VITE_*` keys in [src/config/public-env.ts](src/config/public-env.ts) and read them through `clientEnv`. Production builds read public values from the build environment. Declare secrets in [env.ts](env.ts), read them from `void/env` inside a request in a `*.server.ts` module, and set production values with `npx void secret put NAME`. Never put a secret in a `VITE_*` key.

[src/server.ts](src/server.ts) handles response headers for rendered pages, Markdown, and redirects. [public/_headers](public/_headers) covers static files. For visitor counts on a proxied domain, enable [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/get-started/) in the dashboard.

## Working with agents

Start Claude Code or Codex in the project folder so it loads the hooks. Trust the project in Codex. If your client needs `CLAUDE.md`, use `@AGENTS.md` to load [AGENTS.md](AGENTS.md). Put local permissions in the ignored `.claude/settings.local.json`.

## License

[MIT](LICENSE)
