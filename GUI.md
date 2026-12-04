# GUI — Untitled design language

Use this guide and the accompanying skills to build with the theme. `src/styles/app.css` and `src/components/ui/` implement it, and they take precedence over the reference snapshot in `gui/themes/`.

## Find the actual theme values

The [theme index](gui/themes.md) links to the included project’s literal font families and weights, text sizes, line heights, letter spacing, spacing, radii, borders, shadows, motion, and resolved CSS variables for both modes. Each theme links to its effective component token assignments, including defaults, shared parts, variants, and states.

These references capture the project at download time. After deliberate local customization, the app’s active token definitions and components take precedence. Read only the theme and component sections needed by the task.

## Rules for UI work

Use `graphical-ui` whenever creating or editing an interface in this project, including when the user does not mention Graphical or the skill. A request for a new screen or interface uses the existing design system by default.

- Locate the active theme, color mode, shared components, and nearby patterns before choosing styles. Preserve existing behavior and intentional customizations. When simplifying styles, preserve established values and relationships while consolidating equivalent roles under [Theme ownership](gui/theme-contract.md); change values where the requested theme change calls for it.
- Use only existing theme tokens or verified aliases for theme-controlled styling, as defined in [Theme ownership](gui/theme-contract.md#existing-tokens-and-components). Report missing choices; creating UI does not itself authorize expanding the theme.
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
| Ownership, token definitions, shared assignments, and deliberate theme changes | [Theme contract](gui/theme-contract.md) |
| Hierarchy, composition, navigation, charts, and clear controls | [Interface judgment](gui/interface-judgment.md) |
| Color, typography, spacing, surfaces, icons, and motion | [Foundations](gui/foundations.md) |
| Installing selected free fonts/icons and handling licensed selections | [Font and icon setup](gui/assets.md) |
| Working with Base UI primitives | [Base UI](gui/base-ui.md) |
| Custom markup and existing component libraries | [Custom components](gui/custom-components.md) |
| The downloaded project’s concrete values and assignments | [Theme reference](gui/themes.md) |
| Proportional checks and integration failures | [Verification](gui/verification.md) |

| Request | Skill |
| --- | --- |
| Build or edit UI using the current theme | `graphical-ui` |
| Apply the supplied theme to an existing interface | `graphical-convert` |
| Find theme drift and repair it when requested | `graphical-audit` |
