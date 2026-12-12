import { readFile } from "node:fs/promises";
import { SourceMap } from "node:module";

function inspectElement(el) {
  const { x, y, width, height } = el.getBoundingClientRect();
  const visible =
    width > 0 &&
    height > 0 &&
    el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  function hitTest() {
    if (!visible) return "hidden";
    const hit = document.elementFromPoint(x + width / 2, y + height / 2);
    if (!hit) return "outside viewport";
    if (el.contains(hit)) return "reachable";
    return "covered by " + hit.localName + (hit.id ? "#" + hit.id : "");
  }
  const ancestors = [];
  let node = el;
  for (let depth = 0; node && depth < 4; depth++) {
    const style = getComputedStyle(node);
    const props = [
      ["margin", style.margin],
      ["padding", style.padding],
      ["gap", style.gap],
      ["overflow", style.overflow],
      ["align", style.alignItems],
      ["justify", style.justifyContent],
    ].filter(([, v]) => v && !["0px", "normal", "visible", "auto"].includes(v));
    ancestors.push({ tag: node.localName, display: style.display, ...Object.fromEntries(props) });
    node = node.parentElement;
  }
  const frames = [];
  const key = Object.keys(el).find((s) => s.startsWith("__reactFiber$"));
  let current = key ? Object.getOwnPropertyDescriptor(el, key)?.value : undefined;
  for (let d = 0; current && d < 28 && frames.length < 4; d++, current = current.return) {
    const debug = Object.getOwnPropertyDescriptor(current, "_debugStack")?.value;
    if (!(debug instanceof Error)) continue;
    const row = debug.stack?.split("\n").find((line) => line.includes(location.origin + "/src/"));
    if (!row) continue;
    const match = /at (.+?) \((https?:\/\/.*):(\d+):(\d+)\)/.exec(row);
    if (!match) continue;
    const url = new URL(match[2]);
    if (
      url.origin !== location.origin ||
      !url.pathname.startsWith("/src/") ||
      frames.some((f) => f.path === url.pathname)
    )
      continue;
    frames.push({
      component: match[1],
      url: url.href,
      path: url.pathname,
      line: Number(match[3]),
      column: Number(match[4]),
    });
  }
  const style = getComputedStyle(el);
  const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, fontStyle } = style;
  const typography = { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, fontStyle };
  const basic = [fontStyle, fontWeight, fontSize + "/" + lineHeight, fontFamily].join(" ");
  return {
    x,
    y,
    width,
    height,
    center: hitTest(),
    visible,
    pointerEvents: style.pointerEvents,
    focused: el === document.activeElement,
    disabled: el.matches(':disabled,[aria-disabled="true"]'),
    ancestors,
    typography,
    font: style.font || basic,
    color: style.color,
    background: style.backgroundColor,
    radius: style.borderRadius,
    position: style.position,
    opacity: style.opacity,
    frames,
  };
}

async function originalSource(frame, base) {
  const url = new URL(frame.url);
  if (
    url.origin !== base ||
    !/^\/src\/[a-zA-Z0-9_.$()/+-]+\.[jt]sx?$/.test(url.pathname) ||
    url.pathname.includes("/../")
  )
    return null;
  const path = url.pathname.slice(1);
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(750) });
  const body = await response.text();
  const match =
    /sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z\d+/=]+)/.exec(body);
  if (!match) return null;
  const raw = JSON.parse(Buffer.from(match[1], "base64").toString());
  const mapped = new SourceMap(raw).findEntry(frame.line - 1, frame.column - 1);
  if (!Number.isInteger(mapped.originalLine)) return null;
  const local = await readFile(path, "utf8");
  if (!raw.sourcesContent?.includes(local)) return null;
  const text = local.split("\n")[mapped.originalLine]?.trim();
  if (!text) return null;
  const owner = frame.component.startsWith("_")
    ? (text.match(/^<([A-Z]\w+)/)?.[1] ?? "JSX")
    : frame.component;
  return { component: owner, file: path, line: mapped.originalLine + 1 };
}

function describeAncestor({ tag, display, ...rest }) {
  const props = Object.entries(rest).map(([key, value]) => key + " " + value);
  return [tag, display, ...props].join(" · ");
}

const rounded = (n) => Math.round(n * 100) / 100;

export async function inspect(run, selector = run.request.inspect) {
  const locator = run.page.locator(selector);
  const count = await locator.count();
  if (count !== 1) throw new Error("--inspect needs one match. Found " + count + ".");
  const { frames, ...data } = await locator.evaluate(inspectElement, undefined, { timeout: 700 });
  const locations = run.request.origin
    ? []
    : await Promise.all(frames.map((frame) => originalSource(frame, run.origin).catch(() => null)));
  const sources = locations.filter(Boolean);
  const status = [
    data.center,
    data.focused ? "focused" : "",
    data.disabled ? "disabled" : "",
    data.pointerEvents === "none" ? "pointer-events none" : "",
  ].filter(Boolean);
  const size = [rounded(data.width), rounded(data.height)].join(" × ");
  const position = [rounded(data.x), rounded(data.y)].join(", ");
  run.add("inspect", { ...data, sources }, [
    size + " CSS px at " + position + " · " + status.join(", "),
    data.font + " · " + data.color,
    "background " + data.background + " · radius " + data.radius + " · " + data.position,
    ...data.ancestors.map(describeAncestor),
    ...sources.map((s) => s.component + " · " + s.file + ":" + s.line),
  ]);
}
