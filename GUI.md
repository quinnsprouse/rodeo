# GUI — Untitled design language

Use this guide to build with the theme. `src/styles/app.css` and `src/components/ui/` implement it, and they take precedence over the reference snapshot in `gui/themes/`.

## Find the actual theme values

`src/styles/app.css` defines the theme’s fonts, text sizes, spacing, radii, borders, shadows, motion, and colors for both modes. [Component assignments](gui/themes/untitled-components.md) lists the token assignments for each component, including defaults, shared parts, variants, and states. Search it for the component you are building.

The assignments capture the theme at download time. After deliberate local customization, the app’s active token definitions and components take precedence. Read only the theme and component sections needed by the task.

## Rules for UI work

A request for a new screen or interface uses the existing design system by default.

- Locate the active theme, color mode, shared components, and nearby patterns before choosing styles. Preserve existing behavior and intentional customizations. When simplifying styles, preserve established values and relationships; change values where the requested theme change calls for it.
- Use only existing theme tokens or verified aliases for theme-controlled styling. Report missing choices; creating UI does not itself authorize expanding the theme.
- Keep named references at use sites. Typography includes font role, weight, size, line height, and letter spacing. Literal values belong in token definitions.
- Bias toward minimalism and simplicity. Follow [Interface judgment](gui/interface-judgment.md): useful titles, content, and actions; omit decorative eyebrows, filler subtitles, slogans, and redundant explanations. Supporting copy must contribute necessary information.
- Prefer existing components and variants, then compositions of available primitives. New components fill missing capabilities and still use existing tokens. Default to `text-wrap: pretty` for wrapping interface text under [Foundations](gui/foundations.md).
- Grid tracks, breakpoints, content widths, aspect ratios, and positioning can be structural choices. Preserve verified aliases, meaningful data encodings, and external widgets in context.
- Preserve keyboard focus, accessible labels, form values, interaction states, and theme propagation into portals. Render edges with composed box shadows and zero native border width, retaining opacity and theme stroke placement.
- Preserve dependency versions, ranges, overrides, and lockfiles. Check APIs against installed versions and follow the project’s verification and browser-review policy.

## Read what the task needs

For interface creation or revision, read Interface judgment and Foundations, then the relevant component guide. A small edit does not trigger an application-wide audit.

| Need | Reference |
| --- | --- |
| Hierarchy, composition, navigation, charts, and clear controls | [Interface judgment](gui/interface-judgment.md) |
| Color, typography, spacing, surfaces, icons, and motion | [Foundations](gui/foundations.md) |
| Custom markup and existing component libraries | [Custom components](gui/custom-components.md) |
| Token assignments for each component | [Component assignments](gui/themes/untitled-components.md) |
