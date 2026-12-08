export type Theme = "light" | "dark";

interface CanvasColors {
  body: string | undefined;
  chrome: Record<Theme, string>;
}

export const canvases = {
  background: { body: undefined, chrome: { light: "#ffffff", dark: "#000000" } },
  card: { body: "bg-card", chrome: { light: "#fafafa", dark: "#202020" } },
} satisfies Record<string, CanvasColors>;

export type Canvas = keyof typeof canvases;

const storageKey = "rodeo-theme";
const systemDark = "(prefers-color-scheme: dark)";
export const followsSystem = "light dark";
const schemeMeta = 'meta[name="color-scheme"]';

function chosenTheme(key: string): Theme | undefined {
  let stored: string | null;
  try {
    stored = localStorage.getItem(key);
  } catch {
    stored = null;
  }
  return stored === "dark" || stored === "light" ? stored : undefined;
}

function systemTheme(darkQuery: string): Theme {
  return matchMedia(darkQuery).matches ? "dark" : "light";
}

function writeTheme(theme: Theme, scheme: string, metaSelector: string) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  root.style.colorScheme = theme;
  document.querySelector(metaSelector)?.setAttribute("content", scheme);
}

export const themeInitScript = `try{var c=(${String(chosenTheme)})(${JSON.stringify(storageKey)});(${String(writeTheme)})(c||(${String(systemTheme)})(${JSON.stringify(systemDark)}),c||${JSON.stringify(followsSystem)},${JSON.stringify(schemeMeta)})}catch(e){}`;

const subscribers = new Set<() => void>();

export function applyTheme(theme: Theme) {
  writeTheme(theme, chosenTheme(storageKey) ?? followsSystem, schemeMeta);
  for (const notify of subscribers) notify();
}

export function snapToTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.add("theme-snap");
  applyTheme(theme);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => root.classList.remove("theme-snap"));
  });
}

export function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function subscribeToTheme(onChange: () => void) {
  subscribers.add(onChange);
  return () => {
    subscribers.delete(onChange);
  };
}

export function setTheme(theme: Theme, apply: (theme: Theme) => void = snapToTheme) {
  try {
    if (theme === systemTheme(systemDark)) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, theme);
  } catch {
    // why: localStorage throws when the browser blocks site storage, and the theme should
    // still apply to this page.
  }
  apply(theme);
}

function storedOrSystemTheme() {
  return chosenTheme(storageKey) ?? systemTheme(systemDark);
}

function followSystem() {
  const theme = storedOrSystemTheme();
  if (theme !== currentTheme()) snapToTheme(theme);
}

function followOtherTabs(event: StorageEvent) {
  if (event.key === storageKey) applyTheme(storedOrSystemTheme());
}

function followSystemAndOtherTabs() {
  window.matchMedia(systemDark).addEventListener("change", followSystem);
  window.addEventListener("storage", followOtherTabs);
}

if (typeof window !== "undefined") followSystemAndOtherTabs();
