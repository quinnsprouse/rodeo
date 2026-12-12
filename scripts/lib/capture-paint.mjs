import { readFileSync, writeFileSync } from "node:fs";

export async function render(run, paint, options) {
  const studio = await run.page.context().newPage();
  try {
    const images = await studio.evaluate(paint, options);
    for (const [name, url] of Object.entries(images)) {
      if (!url.startsWith("data:image/png;base64,"))
        throw new Error("The " + name + " image is too large. Try --of or a smaller viewport.");
      const file = run.base + "." + name + ".png";
      writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
      run.files.push(file);
    }
  } finally {
    await studio.close();
  }
}

async function paintOverlays({ data, views, source }) {
  const image = new Image();
  image.src = "data:image/png;base64," + source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  const { items, reference, differences, crop, direction } = data;
  const { width, height } = crop;
  context.scale(canvas.width / width, canvas.height / height);
  const [edge, space, alert, paper] = data.dark
    ? ["#58e9cf", "#c9b5ff", "#ffb569", "#101517"]
    : ["#00736a", "#6732be", "#bc3b0d", "#ffffff"];
  const center = (box) => Math.min(height, Math.max(0, box.y + box.height / 2));
  const precision = data.viewport.dpr > 1 ? 2 : 1;
  const value = (n) => Number(n.toFixed(precision));
  function line(x, y, x2, y2, color, alpha = 1, dash = []) {
    context.strokeStyle = color;
    context.globalAlpha = alpha;
    context.setLineDash(dash);
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x2, y2);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
  }
  function frame(box, color) {
    const { x, y, width: w, height: h } = box;
    context.fillStyle = color;
    context.globalAlpha = 0.08;
    context.fillRect(x, y, w, h);
    context.globalAlpha = 0.95;
    context.strokeStyle = color;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    context.globalAlpha = 1;
  }
  function tag(text, x, y, color) {
    context.font = "bold 10px ui-monospace, monospace";
    const w = Math.ceil(context.measureText(text).width) + 9;
    const left = Math.round(Math.max(0, Math.min(width - w, x - w / 2)));
    const top = Math.round(Math.max(0, Math.min(height - 15, y - 7.5)));
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(left, top, w, 15, 3);
    context.fill();
    context.fillStyle = paper;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, left + w / 2, top + 8);
  }
  function grid() {
    const step = data.grid;
    const alpha = (i) => (i % 4 ? 0.14 : data.dark ? 0.42 : 0.38);
    for (let i = 0; i * step < width; i++)
      line(i * step + 0.5, 0, i * step + 0.5, height, edge, alpha(i));
    for (let i = 0; i * step < height; i++)
      line(0, i * step + 0.5, width, i * step + 0.5, edge, alpha(i));
  }
  function guides() {
    const start = reference.rowStart?.value;
    const inset = reference.inset?.value;
    if (start !== undefined && direction === "vertical") {
      line(start + 0.5, 0, start + 0.5, height, edge);
      if (inset) line(start + inset + 0.5, 0, start + inset + 0.5, height, edge, 0.9, [4, 3]);
    }
    if (start !== undefined && direction === "horizontal")
      line(0, start + 0.5, width, start + 0.5, edge);
    for (const { row, box, index, prior } of items) {
      const issue = differences.find((diff) => diff.index === index);
      const color = issue ? alert : edge;
      line(box.x + 0.5, box.y, box.x + 0.5, box.y + box.height, color);
      if (prior) line(prior.x, center(prior), box.x, center(prior), color, 0.9, [3, 2]);
      else line(box.x, center(box), box.x + box.width, center(box), color, 0.54, [3, 3]);
      if (issue) {
        frame(box, alert);
        tag(
          (issue.delta > 0 ? "+" : "") + value(issue.delta) + " px",
          row.x + row.width - 29,
          row.y + 9,
          alert,
        );
      }
    }
  }
  function spacing() {
    for (const { row, box, prior, gap, inset, gapAfter, index } of items) {
      const off = (field) =>
        differences.some((diff) => diff.index === index && diff.field === field);
      const start = prior ? prior.x + prior.width : row.x;
      const distance = gap ?? inset;
      const y = center(box);
      if (distance > 0) {
        const color = off("gap") || off("inset") ? alert : space;
        line(start, y, box.x, y, color);
        line(start, y - 4, start, y + 4, color);
        line(box.x, y - 4, box.x, y + 4, color);
        const middle = (start + box.x) / 2;
        const labelY = row.y - 9;
        if (distance >= 28) tag(value(distance), middle, y - 10, color);
        else if (labelY >= 8 && (index === 2 || color === alert || !reference.gap)) {
          line(middle, y, middle, labelY, color, 0.55);
          tag(value(distance), middle, labelY, color);
        }
      }
      if (gapAfter > 0) {
        const color = off("gapAfter") ? alert : space;
        const x = row.x + row.width;
        const bottom = row.y + row.height;
        if (direction === "vertical") {
          const middle = (x + row.x) / 2;
          context.fillStyle = color;
          context.globalAlpha = 0.09;
          context.fillRect(row.x, bottom, row.width, gapAfter);
          context.globalAlpha = 1;
          line(middle - 21, bottom, middle - 21, bottom + gapAfter, color);
          line(middle - 24, bottom + 0.5, middle - 18, bottom + 0.5, color);
          line(middle - 24, bottom + gapAfter - 0.5, middle - 18, bottom + gapAfter - 0.5, color);
          if (gapAfter >= 14) tag(value(gapAfter), middle, bottom + gapAfter / 2, color);
        } else {
          line(x, row.y, x, bottom, color);
          line(x + gapAfter, row.y, x + gapAfter, bottom, color);
          tag(value(gapAfter), x + gapAfter / 2, row.y + 8, color);
        }
      }
    }
  }
  function boxes() {
    for (const { row, box, index, clipped } of items) {
      frame(row, edge);
      if (
        box.x !== row.x ||
        box.width !== row.width ||
        box.y !== row.y ||
        box.height !== row.height
      )
        frame(box, space);
      tag(index, row.x + 10, row.y + 9, clipped ? alert : edge);
    }
  }
  function keyboard() {
    for (const { box, warning, step } of data.order) {
      if (box.x >= width || box.y >= height || box.x + box.width <= 0 || box.y + box.height <= 0)
        continue;
      const color = warning ? alert : edge;
      frame(box, color);
      tag(step, box.x + 6, box.y, color);
    }
  }
  const layers = { guides, spacing, boxes, grid, keyboard };
  const result = {};
  for (const view of views) {
    context.drawImage(image, 0, 0, width, height);
    layers[view]();
    result[view] = canvas.toDataURL();
  }
  return result;
}

export function overlays(run, data, views) {
  const source = readFileSync(run.image, "base64");
  return render(run, paintOverlays, { source, data, views });
}
