# Vite+

`vp` wraps Vite, Rolldown, Vitest, Oxlint, Oxfmt, and Vite Task. Run the gates through `npm run check*`. For anything else, use `vp dev`, `vp lint`, `vp fmt`, or `vp test`.

- **Cached gates read every file outside `ignoredDirectories`** in `scripts/lib/project.mjs`. Add a new output or cache directory there, or every gate walks it and misses the cache when it changes.
- **Update Vite+ with `vp migrate`.** On a branch, run `npx --package=vite-plus@<version> vp migrate --no-interactive` before you change any dependency. It rewrites the pins, and `scripts/check-toolchain.mjs` fails until they match Vite+.
- **`vp dev` is the dev server, not the `dev` script.** Run a package script with `vp run <name>`. There is no `vp vitest` or `vp oxlint`.
