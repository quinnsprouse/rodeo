# TanStack Start

Load data in route loaders and keep server-only code in `*.server.ts`. Lint and the browser tests enforce most of this. These are the traps they can't see.

- **Loaders run on both sides.** Put secrets and privileged work behind a server function, never in the loader body.
- **Start independent requests together in a server function.** Lint rejects a loader that awaits one request and then a second request that doesn't need the first result. Lint can't see the same wait inside a server function's handler, so use `Promise.all` there too.
- **Search params need a schema too**, in `validateSearch`. Wrap a field in `z.catch(schema, fallback)` when a bad value should fall back instead of throwing.
- **Refresh with `router.invalidate()`** after a mutation, or to retry a failed loader.
- **Give each page a title, description, and listing policy in `staticData.page`.** Use `site.title` and `site.description` to inherit them. Set `listed: true` for a public listing. A route like `/products/$id` needs `listed: false` and a concrete `examplePath: "/products/demo"` in the page object. Use a public sample the test server can render. The root `head`, the sitemap, and `llms.txt` read it through `src/config/pages.ts`. Put a preload that one page needs in that page's `head`, not the root's. A same-name `meta` pair such as `theme-color` goes in the root `shellComponent`, because `HeadContent` keeps one `meta` per name.
- **Every page has a Markdown twin** at its path plus `.md`, converted from the finished HTML of its `<main>`. Spread `excludeFromMarkdown` from `@/lib/page-markdown` on an element that means nothing as text, such as a toggle. A collapsed panel is `hidden` in the server HTML, so the twin leaves its content out.
- **Build URLs with `src/lib/page-url.ts`**, which keeps every link on the site's origin.
- **A third-party script needs a CSP change first.** The CSP in `vite.config.ts` has no `script-src`, because hydration uses inline scripts. Add one with a nonce. Skullet's inline measuring script then needs the same nonce, passed to `SkulletProvider`.
- **After you add or delete a route from the shell, run `node scripts/generate-route-tree.mjs`** before `tsc` or `vp lint`, or they report unsafe `any` errors from the stale route tree.

To load data, put URL state in `loaderDeps`, call a server function from the feature or `src/lib/` in the route's `loader`, and return a failure as a typed result instead of throwing.
