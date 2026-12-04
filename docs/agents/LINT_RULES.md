# Lint rules

When you correct the same mistake twice, make it a rule instead of more prose.

- **Prefer a compiler check or a built-in rule.** Prove its valid and invalid cases as probes in the matching topic under `lint/policy/`, which `lint/policy.test.ts` lints in one run.
- **Write a custom rule only when nothing built in fits.** Give it its own module in `lint/rules/`, put the fix in its message, and add it to the `rules` export in `lint/rules.js`.
- **Explain a third-party rule whose message misleads here** with a hint in `scripts/lib/lint-hints.mjs`. The hooks print it under that rule's error.

**The test:** could an agent fix the error from its message alone? If not, the message is the bug.
