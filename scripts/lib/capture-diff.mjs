import { createHash } from "node:crypto";

import { PNG } from "pngjs";

export function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function summarize(tree, items) {
  for (const node of tree) {
    if (typeof node === "string") continue;
    const { role, name, box, children, url: _url, ...state } = node;
    const key = role + (name ? " " + JSON.stringify(name.slice(0, 100)) : "");
    if (name || Object.keys(state).length > 0) items.push({ key, box, state });
    if (children) summarize(children, items);
  }
}

export function evidence(tree, focus) {
  const items = [];
  summarize(tree, items);
  const semantic = digest(
    JSON.stringify(tree, (key, value) => (key === "box" ? undefined : value)),
  );
  return { semantic, focus, items };
}

function dimensions({ width, height }) {
  return [width, height];
}

function pixels(before, after) {
  if (before.equals(after)) return null;
  const a = PNG.sync.read(before);
  const b = PNG.sync.read(after);
  const { width, height } = b;
  if (a.width !== width || a.height !== height) return { from: dimensions(a), to: dimensions(b) };
  let count = 0;
  let maxChannelDelta = 0;
  let left = width;
  let top = height;
  let right = 0;
  let bottom = 0;
  for (let offset = 0; offset < b.data.length; offset += 4) {
    if (a.data.readUInt32LE(offset) === b.data.readUInt32LE(offset)) continue;
    const x = (offset / 4) % width;
    const y = Math.floor(offset / 4 / width);
    count += 1;
    for (let channel = offset; channel < offset + 4 && maxChannelDelta < 255; channel += 1) {
      maxChannelDelta = Math.max(maxChannelDelta, Math.abs(a.data[channel] - b.data[channel]));
    }
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return count
    ? { count, maxChannelDelta, x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
    : null;
}

function change(value) {
  return (value > 0 ? "+" : "") + Number(value.toFixed(2)) + "px";
}

function movement(a, b) {
  if (!a || !b) return [];
  return ["x", "y", "width", "height"]
    .filter((k) => Math.abs(b[k] - a[k]) > 0.5)
    .map((k) => k + " " + change(b[k] - a[k]));
}

function itemChanges(before, after) {
  const old = Map.groupBy(before.items, (item) => item.key);
  const geometry = [];
  const accessible = [];
  for (const { key, box, state } of after.items) {
    const match = old.get(key)?.shift();
    if (!match) {
      accessible.push("+ " + key);
      continue;
    }
    const moved = movement(match.box, box);
    if (moved.length) geometry.push(key + " · " + moved.join(", "));
    if (JSON.stringify(match.state) !== JSON.stringify(state))
      accessible.push(key + " · " + JSON.stringify(match.state) + " → " + JSON.stringify(state));
  }
  for (const items of old.values()) for (const { key } of items) accessible.push("- " + key);
  if (before.semantic !== after.semantic && !accessible.length)
    accessible.push("Accessible content or order changed");
  return { geometry, accessible };
}

export function compare(before, after, original, latest) {
  const { geometry, accessible } = itemChanges(before, after);
  const focus = before.focus === after.focus ? null : { from: before.focus, to: after.focus };
  const difference = pixels(original, latest);
  const changed = Boolean(difference || focus || geometry.length || accessible.length);
  return { changed, pixels: difference, focus, accessible, geometry };
}

function pixelSummary(diff) {
  if (!diff) return "same pixels";
  if (diff.from) return "resized " + diff.from.join("×") + " → " + diff.to.join("×");
  return (
    diff.count +
    " changed pixels in " +
    diff.width +
    "×" +
    diff.height +
    " at " +
    diff.x +
    "," +
    diff.y +
    " · max channel delta " +
    diff.maxChannelDelta +
    "/255"
  );
}

function comparisonLines({ shot, pixels: diff, accessible, focus, geometry }) {
  const lines = [...accessible, ...geometry];
  if (focus) lines.unshift("focus " + (focus.from ?? "none") + " → " + (focus.to ?? "none"));
  const info = lines.length ? "" : " · pixel-only difference";
  const summary = (shot ? shot + " · " : "") + pixelSummary(diff) + info;
  const more = lines.length > 5 ? ["+" + (lines.length - 5) + " more in --json"] : [];
  return [summary, ...lines.slice(0, 5), ...more];
}

export function differences(comparison) {
  return comparison.filter((item) => item.changed).flatMap(comparisonLines);
}
