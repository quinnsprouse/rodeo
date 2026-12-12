import { writeFileSync } from "node:fs";

import { shoot } from "#tooling/capture-steps";

function observe() {
  const intervals = [];
  const latest = new Map();
  const range = document.createRange();
  const hidden = new Set(["clip", "hidden"]);
  function record(key, reading) {
    const prior = latest.get(key);
    const { kind, label, lines, excess } = reading;
    if (
      prior &&
      prior.to === innerWidth - 1 &&
      prior.kind === kind &&
      prior.label === label &&
      prior.lines === lines
    ) {
      prior.to = innerWidth;
      if (excess) prior.excess = Math.max(prior.excess, excess);
      return;
    }
    const interval = { from: innerWidth, to: innerWidth, ...reading };
    intervals.push(interval);
    latest.set(key, interval);
  }

  function countLines(node) {
    const lines = new Set();
    for (const child of node.childNodes) {
      if (child.nodeType !== Node.TEXT_NODE || !child.textContent.trim()) continue;
      range.selectNodeContents(child);
      for (const rect of range.getClientRects()) {
        if (rect.width > 0 && rect.height > 0) lines.add(Math.round(rect.y));
      }
    }
    return lines.size;
  }

  function check(node, index) {
    if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
    const lines = countLines(node);
    const x = node.clientWidth ? node.scrollWidth - node.clientWidth : 0;
    const y = node.clientHeight ? node.scrollHeight - node.clientHeight : 0;
    if (lines < 2 && x <= 0 && y <= 0) return;
    const style = getComputedStyle(node);
    const label = (
      node.getAttribute("aria-label") ||
      node.textContent.trim().replace(/\s+/g, " ") ||
      node.localName
    ).slice(0, 70);
    const element = node.id ? "#" + CSS.escape(node.id) : node.localName;
    const details = { label, element, index };
    if (lines > 1) record(index + "text", { ...details, kind: "wrap", lines });
    if (x > 0 && !["scroll", "auto"].includes(style.overflowX))
      record(index + "x", {
        ...details,
        kind: hidden.has(style.overflowX) ? "clip" : "overflow",
        axis: "x",
        excess: x,
      });
    if (y > 0 && hidden.has(style.overflowY))
      record(index + "y", { ...details, kind: "clip", axis: "y", excess: y });
  }

  function read(roots, width, strict) {
    if (width !== innerWidth)
      throw new Error("Viewport stayed at " + innerWidth + "px while scanning " + width + "px.");
    const excess = document.documentElement.scrollWidth - width;
    if (excess > 0) record("page", { label: "document", kind: "overflow", axis: "x", excess });
    const root = roots[0];
    if (!root || !root.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
      record("scope", { kind: root ? "hidden" : "missing", label: "capture scope" });
      return;
    }
    if (strict && roots.length > 1) record("scope", { kind: "ambiguous", label: "capture scope" });
    check(root, 0);
    let index = 0;
    for (const child of root.querySelectorAll("*")) {
      index += 1;
      check(child, index);
    }
  }
  return { read, intervals };
}

function describe({ from, to, label, kind, axis, lines, excess }) {
  const at = (from === to ? from : from + "–" + to) + "px";
  const detail = lines
    ? "wraps to " + lines + " lines"
    : excess
      ? kind + " " + axis + " up to " + excess + "px"
      : kind;
  return at + " · " + detail + " · " + label;
}

function summary({ intervals, from, to }) {
  const ordered = [...new Set(intervals.map(describe))];
  const lines = ["Checked " + (to - from + 1) + " widths · " + from + "–" + to + " CSS px"];
  if (!ordered.length) lines.push("No wrapping, clipping or overflow detected.");
  else lines.push(...ordered.slice(0, 10));
  if (ordered.length > 10) lines.push(ordered.length - 10 + " more intervals in responsive JSON");
  return lines;
}

function resize({ cdp, request }, width, height) {
  return cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    mobile: false,
    deviceScaleFactor: request.dpr,
  });
}

async function sample(run, monitor, scope, height, width) {
  const { request, progress } = run;
  progress.doing = "scanning " + width + "px";
  await resize(run, width, height);
  await scope.evaluateAll(
    (nodes, options) => options.monitor.read(nodes, options.width, options.strict),
    { monitor, width, strict: request.strict },
  );
  if (width < request.responsive.to) await sample(run, monitor, scope, height, width + 1);
}

async function proof(run, scope, height, width) {
  await resize(run, width, height);
  const file = run.base + ".width-" + width + ".png";
  const visible = await scope.first().isVisible();
  const request = visible ? run.request : { ...run.request, of: undefined, fullPage: false };
  await shoot({ ...run, request }, file);
  run.files.push(file);
  return { width, file, viewport: !visible };
}

async function boundary(run, scope, data) {
  if (!run.request.of) return [];
  const { from, to, intervals, height } = data;
  const edge = intervals.find((issue) => issue.from > from || issue.to < to);
  if (!edge) return [];
  const left = edge.from > from ? edge.from - 1 : edge.to;
  const first = await proof(run, scope, height, left);
  const second = await proof(run, scope, height, left + 1);
  return [first, second];
}

export async function responsive(run) {
  const { page, request, base } = run;
  const { from, to } = request.responsive;
  const { height } = page.viewportSize();
  const scope = page.locator(request.of ?? "body");
  const monitor = await page.evaluateHandle(observe);
  try {
    await sample(run, monitor, scope, height, from);
    const found = await monitor.evaluate((state) => state.intervals);
    const intervals = found.toSorted(
      (a, b) => Number(a.kind === "wrap") - Number(b.kind === "wrap"),
    );
    const data = { from, to, height, intervals };
    data.boundary = await boundary(run, scope, data);
    const file = base + ".responsive.json";
    writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
    run.files.push(file);
    run.add("responsive", data, summary(data));
  } finally {
    await monitor.dispose();
    await resize(run, page.viewportSize().width, height);
  }
}
