import { writeFileSync } from "node:fs";

import { overlays } from "#tooling/capture-paint";

function trace(root, clip) {
  const crop = clip ?? { x: scrollX, y: scrollY, width: innerWidth, height: innerHeight };
  const visited = new Set();
  const baseline = new Map();
  const skipped = [];
  const excluded = [];
  const radios = new Map();
  const custom = "[role=button],[role=link],[role=checkbox],[role=switch],[role=textbox]";
  const selector =
    "a[href],button,input,select,textarea,summary,iframe,video[controls],audio[controls],[tabindex],[contenteditable=true]," +
    custom;
  const label = (node) => {
    const ids = node.getAttribute("aria-labelledby")?.split(/\s+/) ?? [];
    const text = ids
      .map((id) => root.ownerDocument.getElementById(id)?.textContent)
      .join(" ")
      .trim();
    return (
      text ||
      node.getAttribute("aria-label") ||
      node.labels?.[0]?.innerText ||
      node.innerText ||
      node.title ||
      node.id ||
      node.localName
    )
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 80);
  };
  const boxOf = (node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return { x: x + scrollX - crop.x, y: y + scrollY - crop.y, width, height };
  };
  const styleOf = (node) => {
    const css = root.ownerDocument.defaultView.getComputedStyle(node);
    const outlined =
      css.outlineStyle !== "none" &&
      parseFloat(css.outlineWidth) > 0 &&
      css.outlineColor !== "rgba(0, 0, 0, 0)";
    return {
      outline: outlined ? css.outline : null,
      shadow: css.boxShadow,
      other: [css.borderColor, css.color, css.backgroundColor, css.textDecoration].join("|"),
    };
  };
  function remember(node) {
    if (
      !node.matches(selector) ||
      node.matches(":disabled") ||
      node.closest("[inert]") ||
      !node.checkVisibility({ visibilityProperty: true })
    )
      return;
    if (node.tabIndex < 0 && !node.isContentEditable) {
      if (node.matches(custom) && !node.hasAttribute("tabindex")) skipped.push(label(node));
      else if (
        node.matches("a[href],button,input,select,textarea," + custom) &&
        !node.closest(
          "[role=tablist],[role=listbox],[role=menu],[role=toolbar],[role=radiogroup],[role=grid]",
        )
      )
        excluded.push(label(node));
      return;
    }
    if (node.matches("input[type=radio]") && node.name) {
      const group = radios.get(node.form) ?? new Map();
      radios.set(node.form, group);
      const prior = group.get(node.name);
      if (prior && !node.checked) return;
      if (prior) baseline.delete(prior);
      group.set(node.name, node);
    }
    baseline.set(node, {
      label: label(node),
      box: boxOf(node),
      style: node.matches(":focus") ? undefined : styleOf(node),
    });
  }
  function scan(container) {
    for (const node of container.querySelectorAll("*")) {
      remember(node);
      if (node.shadowRoot) scan(node.shadowRoot);
    }
  }
  remember(root);
  scan(root);
  if (root.shadowRoot) scan(root.shadowRoot);
  function indicator(node, prior) {
    if (!node.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
      return "invisible";
    const now = styleOf(node);
    if (now.outline && now.outline !== prior?.outline) return "outline";
    if (now.shadow !== "none" && now.shadow !== prior?.shadow) return "shadow";
    if (prior && now.other !== prior.other) return "style change";
    return "none detected";
  }
  let outside = 0;
  let crossedBrowser = false;
  function read() {
    let node = document.activeElement;
    while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
    if (!node || node === document.body) {
      crossedBrowser = true;
      outside += 1;
      return outside > 1 ? { stop: "no focus" } : {};
    }
    outside = 0;
    if (visited.has(node)) return { stop: "repeat" };
    visited.add(node);
    const before = baseline.get(node);
    if (!before && !root.contains(node)) return {};
    const focus = indicator(node, before?.style);
    const hidden = Boolean(node.closest('[aria-hidden="true"]'));
    const box = before?.box ?? boxOf(node);
    const warning = hidden || focus === "none detected" || focus === "invisible";
    return {
      item: {
        name: label(node),
        role: node.getAttribute("role") || node.localName,
        box,
        focus,
        hidden,
        warning,
      },
    };
  }
  function result() {
    const unseen = [...baseline]
      .filter(([node]) => !visited.has(node))
      .map(([, info]) => info.label);
    return {
      unseen,
      skipped,
      excluded,
      crop,
      crossedBrowser,
      viewport: { dpr: devicePixelRatio },
      dark: matchMedia("(prefers-color-scheme: dark)").matches,
    };
  }
  return { read, result };
}

async function advance(run, monitor, order, step) {
  const { page, progress, request } = run;
  progress.doing = "checking Tab " + step;
  await page.keyboard.press("Tab");
  const { item, stop } = await monitor.evaluate((state) => state.read());
  if (stop) return { step, stop };
  if (item) {
    const [focused] = await page
      .locator(":focus")
      .first()
      .ariaSnapshotJSON({ depth: 1, timeout: 350 })
      .catch(() => []);
    if (focused?.name) item.name = focused.name;
    if (focused?.role) item.role = focused.role;
    order.push({ step, ...item });
  }
  if (step >= request.keyboard) return { step, stop: "limit" };
  return advance(run, monitor, order, step + 1);
}

function describe(data) {
  const { order, stop, unseen, skipped, step } = data;
  const lines = [step + " Tab presses · stopped at " + stop];
  for (const item of order.slice(0, 24)) {
    const note = item.hidden ? " · aria-hidden" : "";
    lines.push(
      item.step + " " + item.role + " " + JSON.stringify(item.name) + " · " + item.focus + note,
    );
  }
  if (order.length > 24) lines.push("+" + (order.length - 24) + " more in keyboard JSON");
  if (unseen.length)
    lines.push(
      "Not reached" +
        (stop === "limit" ? " before limit" : "") +
        " · " +
        unseen.slice(0, 8).join(", "),
    );
  if (skipped.length) lines.push("Check for missing tab stops · " + skipped.slice(0, 8).join(", "));
  if (data.excluded.length)
    lines.push("Removed from tab order · " + data.excluded.slice(0, 8).join(", "));
  if (stop === "repeat" && !data.crossedBrowser && unseen.length)
    lines.push("Focus repeated inside the page. Check for an intentional focus trap.");
  return lines;
}

export async function keyboard(run) {
  const { page, request, base } = run;
  const root = page.locator(request.of ?? "body").first();
  const monitor = await root.evaluateHandle(trace, run.clip, { timeout: 2000 });
  try {
    const order = [];
    const stopped = await advance(run, monitor, order, 1);
    const state = await monitor.evaluate((tracker) => tracker.result());
    const data = { ...state, ...stopped, order };
    const file = base + ".keyboard.json";
    writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
    run.files.push(file);
    run.add("keyboard", data, describe(data));
    await overlays(run, data, ["keyboard"]);
  } finally {
    await monitor.dispose();
  }
}
