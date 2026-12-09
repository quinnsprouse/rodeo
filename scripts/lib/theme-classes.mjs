export const themeClasses = {
  text: "text-s",
  heading: "text-l",
  weight: "font-heavy",
  mutedText: "text-muted-foreground",
  surface: "bg-card",
  radius: "rounded-s",
  space: "m",
  edge: "ring-border",
  dividers: ["divider-t", "divider-b", "divider-r"],
  focusRing: "inset-ring-primary-transparent",
};

export const spacingNamesShadowingContainers = ["xs", "xl"];

export const tailwindClassesTheThemeReplaced = {
  "text-sm": themeClasses.text,
  "rounded-md": themeClasses.radius,
  "font-bold": themeClasses.weight,
};

export const themeUtilities = [
  themeClasses.text,
  themeClasses.heading,
  themeClasses.weight,
  themeClasses.mutedText,
  themeClasses.surface,
  themeClasses.radius,
  `p-${themeClasses.space}`,
  themeClasses.edge,
  ...themeClasses.dividers,
  themeClasses.focusRing,
];
