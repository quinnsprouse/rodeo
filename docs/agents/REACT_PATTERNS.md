# React

Lint bans effects and enforces the rules of hooks and state seeded from props, and React Compiler handles memoization. Lint also rejects a store snapshot that is new on every call, a promise that render creates for `use()`, and router state read without `select`. What's left is judgment.

**Effects are banned.** `useEffect`, `useLayoutEffect`, and `useInsertionEffect` are lint errors. Pick the replacement by what the code is for:

- **A value computed from props or state:** derive it during render.
- **A response to a click or a submit:** do the work in the event handler. A timeout the handler starts needs no cleanup when all it does is set state. React ignores that after the component is gone.
- **Data for a page:** load it in the route loader.
- **Browser state, a subscription, or a timer that ticks:** read it through `useSyncExternalStore`, with a server snapshot that matches hydration. Module-level state needs only a `subscribe` function, as in `src/hooks/use-prefers-reduced-motion.ts`. State that belongs to one component lives in a small store that the component creates once with `useState`. The store starts its listener or timer in `subscribe` and stops it in the cleanup, as in `src/hooks/use-play-on-view.ts`. A timer the visitor starts begins in the store's action instead, and the cleanup still stops it. A write outside React, such as `document.title`, goes in the action that changes the value. To pause it, pass `noSubscription` from `@/lib/no-subscription` instead.
- **Work on a DOM node, such as a measurement, an observer, or an animation:** use a ref callback, written as a plain function in the component or in a hook that calls a hook. Return early when the node is `null`, and return a cleanup for anything the callback starts. It needs no dependency list: React Compiler keeps the function the same until a value it reads changes, and React then runs the cleanup and calls it again. The compiler skips a `use` function that calls no hooks, so name a helper that only builds a ref callback without `use`.

The other rules:

- **Setup must be safe to repeat.** React may subscribe twice or call a ref callback twice for one mount, so the cleanup undoes the setup.
- **A store keeps the values it was created with.** Create it from values that never change. When one can change, give the component a `key` so React makes a new one: `<Countdown key={seconds} seconds={seconds} />`.
- **Compose with `children`** instead of growing a list of config props.

**The test:** if you can compute a value during render, don't store it.
