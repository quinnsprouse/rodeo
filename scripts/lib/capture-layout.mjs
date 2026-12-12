import { writeFileSync } from "node:fs";

import { overlays } from "#tooling/capture-paint";

function measure(root, { rows, target, clip, grid, gridOnly }) {
  const crop = clip ?? { x: scrollX, y: scrollY, width: innerWidth, height: innerHeight };
  const style = getComputedStyle(root);
  const tokens = {};
  for (const key of ["zero", "xxs", "xs", "s", "m", "l", "xl", "xxl"]) {
    const token = "--space-" + key;
    const value = style.getPropertyValue(token).trim();
    if (/^\d+(\.\d+)?px$/.test(value)) tokens[parseFloat(value)] = token;
  }
  function rect(node) {
    const { x, y, width, height } = node.getBoundingClientRect();
    return { x: x + scrollX - crop.x, y: y + scrollY - crop.y, width, height };
  }
  function visible(node) {
    const { width, height } = rect(node);
    return (
      node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      width > 0 &&
      height > 0
    );
  }
  function intersects(node) {
    const { x, y, width, height } = rect(node);
    return x < crop.width && x + width > 0 && y < crop.height && y + height > 0;
  }
  function anchor(node, children) {
    if (target === ":scope") return node;
    if (target) return node.querySelector(target);
    if (node.matches("button, a, [role=tab]") && children.length < 2) return node;
    return (
      children.find(
        (child) =>
          !child.matches('svg,img,picture,[aria-hidden="true"]') && child.textContent.trim(),
      ) ?? node
    );
  }
  function preceding(children, text, box) {
    return (
      children
        .filter((child) => !child.contains(text))
        .map(rect)
        .filter(
          (other) =>
            other.x + other.width <= box.x + 0.01 &&
            other.y < box.y + box.height &&
            other.y + other.height > box.y,
        )
        .toSorted((a, b) => b.x + b.width - a.x - a.width)[0] ?? null
    );
  }
  function item(node, index) {
    const children = [...node.children].filter(visible);
    const text = anchor(node, children);
    if (!text || !visible(text))
      throw new Error("No visible --target " + target + " in row " + (index + 1) + ".");
    const name =
      (text.getAttribute("aria-label") || text.innerText || text.textContent || "")
        .trim()
        .split("\n")[0]
        .slice(0, 56) || "Row " + (index + 1);
    const box = rect(text);
    const row = rect(node);
    const prior = text === node ? null : preceding(children, text, box);
    const type = getComputedStyle(text);
    const hidden = new Set(["hidden", "clip"]);
    const clipped =
      (hidden.has(type.overflowX) && text.scrollWidth > text.clientWidth + 1) ||
      (hidden.has(type.overflowY) && text.scrollHeight > text.clientHeight + 1);
    return {
      index: index + 1,
      name,
      row,
      box,
      prior,
      clipped,
      inset: box.x - row.x,
      gap: prior ? box.x - prior.x - prior.width : null,
      centerDelta: prior ? box.y + box.height / 2 - prior.y - prior.height / 2 : null,
      type: { size: type.fontSize, weight: type.fontWeight, lineHeight: type.lineHeight },
    };
  }
  const peers = gridOnly
    ? []
    : [...root.querySelectorAll(rows ?? ':scope > :not([aria-hidden="true"])')].filter(
        (node) => visible(node) && intersects(node),
      );
  if (!peers.length && rows)
    throw new Error("No visible --rows " + rows + " intersect this capture.");
  if (!gridOnly && !peers.length) peers.push(root);
  return {
    unit: "CSS px",
    crop,
    grid,
    tokens,
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
    dark: matchMedia("(prefers-color-scheme: dark)").matches,
    items: peers.map(item),
  };
}

const tolerance = 0.5;

function ordered(items, start, size, cross, span) {
  return (
    items.length > 1 &&
    items.every(({ row }, index) => {
      if (!index) return true;
      const prior = items[index - 1].row;
      return (
        row[start] >= prior[start] + prior[size] - tolerance &&
        row[cross] < prior[cross] + prior[span] &&
        row[cross] + row[span] > prior[cross]
      );
    })
  );
}

function directions(items) {
  if (ordered(items, "y", "height", "x", "width")) return "vertical";
  if (ordered(items, "x", "width", "y", "height")) return "horizontal";
  return "mixed";
}

function common(data, field) {
  const values = data.items
    .map((item) => item[field])
    .filter(Number.isFinite)
    .toSorted((a, b) => a - b);
  if (values.length < 2) return null;
  const value = values[Math.floor(values.length / 2)];
  const count = values.filter((v) => Math.abs(value - v) <= tolerance).length;
  if (count <= values.length / 2) return null;
  const token = ["inset", "gap", "gapAfter"].includes(field) ? data.tokens[value] : undefined;
  return { value, count, total: values.length, token };
}

function compare(data) {
  const { items } = data;
  const direction = directions(items);
  const vertical = direction === "vertical";
  const { start, size, cross } = vertical
    ? { start: "y", size: "height", cross: "x" }
    : { start: "x", size: "width", cross: "y" };
  for (const [i, item] of items.entries()) {
    const next = items[i + 1];
    item.rowStart = direction === "mixed" ? null : item.row[cross];
    item.gapAfter =
      direction === "mixed" || !next ? null : next.row[start] - item.row[start] - item.row[size];
  }
  const fields = ["rowStart", "inset", "gap", "centerDelta", "gapAfter"];
  const reference = Object.fromEntries(fields.map((field) => [field, common(data, field)]));
  const differences = [];
  for (const { index, name, ...item } of items) {
    for (const field of fields) {
      const expected = reference[field]?.value;
      const actual = item[field];
      if (!Number.isFinite(expected) || !Number.isFinite(actual)) continue;
      const delta = actual - expected;
      if (Math.abs(delta) > tolerance)
        differences.push({ index, name, field, expected, actual, delta });
    }
  }
  return { ...data, direction, tolerance, reference, differences };
}

const px = (value) => Number(value.toFixed(2)) + "px";

function describe(data) {
  const { items, direction, reference, differences } = data;
  if (!items.length) return ["grid every " + data.grid + " CSS px"];
  const lines = [items.length + " visible · " + direction + " · CSS px relative to capture"];
  for (const [field, ref] of Object.entries(reference)) {
    if (!ref) continue;
    const token = ref.token ? " " + ref.token : "";
    lines.push(field + " " + px(ref.value) + token + " · " + ref.count + "/" + ref.total);
  }
  for (const { index, name, field, actual, delta } of differences.slice(0, 8)) {
    lines.push(
      "#" +
        index +
        " " +
        name +
        " · " +
        field +
        " " +
        px(actual) +
        " (" +
        (delta > 0 ? "+" : "") +
        px(delta) +
        ")",
    );
  }
  if (differences.length > 8) lines.push(differences.length - 8 + " more in layout JSON");
  for (const item of items.filter((i) => i.clipped).slice(0, 6))
    lines.push("#" + item.index + " " + item.name + " · clipped");
  return lines;
}

export async function layout(run) {
  const { request, page, pace, base, files } = run;
  const { of, rows, target, views, grid } = request;
  const root = page.locator(of ?? "body").first();
  const gridOnly = views.length === 1 && views[0] === "grid" && !rows && !target;
  const options = { grid, rows, target, clip: run.clip, gridOnly };
  const measured = await pace.during(() => root.evaluate(measure, options, { timeout: 2000 }));
  const data = compare({ ...measured, scope: of, rows, target });
  const json = base + ".layout.json";
  writeFileSync(json, JSON.stringify(data, null, 2) + "\n");
  files.push(json);
  run.add("layout", data, describe(data));
  await overlays(run, data, views);
}
